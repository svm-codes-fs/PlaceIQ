"""
End-to-end test of a clean production install, run against the real stack through nginx.

It plays one whole placement season the way a college would, starting from an empty
database: super admin -> new college + admin -> drive -> student sign-up -> verification
-> apply -> shortlist -> interview -> offer -> accept, plus resumes, certifications, mock
interviews, background imports, notifications, data export, password change, sign-out,
account deletion, tenant isolation and the security headers.

    python scripts/e2e_test.py http://localhost <super-admin-password>

Exits non-zero on the first failure.
"""
import io
import sys
import time
from datetime import date, timedelta

import requests

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost'
SUPER_PASSWORD = sys.argv[2] if len(sys.argv) > 2 else ''
API_ONLY = '--api-only' in sys.argv  # local runs without nginx in front
T = 30
passed = 0


def check(condition, message):
    global passed
    if not condition:
        print(f'FAIL: {message}')
        sys.exit(1)
    passed += 1
    print(f'ok   {message}')


class Client(requests.Session):
    """A signed-in browser: cookies plus the CSRF header the app expects."""

    def login(self, username, password):
        r = self.post(f'{BASE}/api/auth/login', json={'username': username, 'password': password}, timeout=T)
        self.sync_csrf()
        return r

    def sync_csrf(self):
        token = self.cookies.get('csrf_access_token')
        if token:
            self.headers['X-CSRF-TOKEN'] = token

    def call(self, method, path, **kw):
        r = self.request(method, f'{BASE}/api{path}', timeout=T, **kw)
        self.sync_csrf()
        return r


def wait_for(fn, what, tries=90, delay=1):
    for _ in range(tries):
        value = fn()
        if value:
            return value
        time.sleep(delay)
    check(False, f'timed out waiting for {what}')


def tiny_pdf(text):
    """A valid one-page PDF with some text, so the resume parser has something to read."""
    stream = f'BT /F1 12 Tf 72 720 Td ({text}) Tj ET'.encode()
    objs = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R '
        b'/Resources << /Font << /F1 5 0 R >> >> >>',
        b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    out = io.BytesIO()
    out.write(b'%PDF-1.4\n')
    offsets = []
    for i, body in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(f'{i} 0 obj\n'.encode() + body + b'\nendobj\n')
    xref = out.tell()
    out.write(f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode())
    for off in offsets:
        out.write(f'{off:010d} 00000 n \n'.encode())
    out.write(f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
    return out.getvalue()


def main():
    wait_for(lambda: _healthy(), 'the API to start', tries=120, delay=2)
    check(requests.get(f'{BASE}/api/health', timeout=T).json() == {'status': 'ok'}, 'health check')

    # --- Clean install: no demo data, no demo sign-in --------------------------------------
    check(requests.get(f'{BASE}/api/auth/demo', timeout=T).json().get('enabled') is False, 'demo sign-in is off')
    check(requests.get(f'{BASE}/api/colleges', timeout=T).json() == [], 'no colleges on a fresh install')

    # --- Security headers through nginx --------------------------------------------------
    if not API_ONLY:
        web_checks()
    api404 = requests.get(f'{BASE}/api/does-not-exist', timeout=T)
    check(api404.status_code == 404 and api404.json().get('error'), 'unknown API routes answer JSON 404')
    check(api404.headers.get('Cache-Control', '').startswith('no-store'), 'API responses are not cached')
    _rest()


def web_checks():
    page = requests.get(f'{BASE}/login', timeout=T)
    check(page.status_code == 200 and '<div id="root">' in page.text, 'app shell served for client routes')
    h = page.headers
    check("frame-ancestors 'none'" in h.get('Content-Security-Policy', ''), 'page has a Content-Security-Policy')
    check(h.get('X-Frame-Options') == 'DENY' and h.get('X-Content-Type-Options') == 'nosniff', 'anti-framing and nosniff headers')
    check(h.get('Cache-Control') == 'no-cache', 'app shell is never cached stale')
    check('nginx/' not in h.get('Server', ''), 'server version hidden')


def _rest():

    # --- Super admin creates the college ---------------------------------------------------
    sup = Client()
    check(sup.login('superadmin', 'wrong-password').status_code == 401, 'wrong super admin password refused')
    check(sup.login('superadmin', SUPER_PASSWORD).status_code == 200, 'super admin created on first start can sign in')
    r = sup.call('POST', '/super/colleges', json={'name': 'Model Polytechnic College', 'code': 'mpc',
                                                 'admin_username': 'mpc_admin', 'admin_email': 'tpo@mpc.example',
                                                 'admin_password': 'admin-pass-123'})
    check(r.status_code == 201 and r.json()['code'] == 'MPC', 'super admin creates a college with its admin')
    r = sup.call('POST', '/super/colleges', json={'name': 'Other College', 'code': 'OTH', 'admin_username': 'oth_admin',
                                                 'admin_email': 'tpo@oth.example', 'admin_password': 'admin-pass-123'})
    check(r.status_code == 201, 'second college for isolation checks')
    r = sup.call('POST', '/super/colleges', json={'name': 'Dup', 'code': 'MPC', 'admin_username': 'x1',
                                                 'admin_email': 'x1@x.example', 'admin_password': 'admin-pass-123'})
    check(r.status_code == 400, 'duplicate college code refused')
    colleges = requests.get(f'{BASE}/api/colleges', timeout=T).json()
    mpc_id = next(c['id'] for c in colleges if c['code'] == 'MPC')
    check(all(c['demo'] is False for c in colleges), 'real colleges are not marked demo')

    admin = Client()
    check(admin.login('mpc_admin', 'admin-pass-123').status_code == 200, 'college admin signs in')
    check(admin.call('GET', '/super/colleges').status_code == 403, 'college admin cannot use super admin pages')
    check(admin.call('GET', '/admin/dashboard').status_code == 200, 'admin dashboard loads on an empty college')
    check(admin.call('GET', '/admin/reports').status_code == 200, 'admin reports load on an empty college')

    # --- Drives ---------------------------------------------------------------------------
    soon = (date.today() + timedelta(days=10)).isoformat()
    drive = {'name': 'Acme Systems', 'role_offered': 'Junior Engineer', 'package_lpa': 6.5, 'min_cgpa': 6.0,
             'max_backlogs': 1, 'allowed_branches': ['CSE', 'ECE'], 'status': 'Upcoming', 'visit_date': soon,
             'required_skills': 'Python, SQL', 'description': 'Campus hiring for diploma engineers.'}
    r = admin.call('POST', '/admin/companies', json=drive)
    check(r.status_code == 201, f'admin creates a drive ({r.status_code} {r.text[:120]})')
    acme = r.json()['id'] if 'id' in r.json() else r.json()['company']['id']
    r = admin.call('POST', '/admin/companies', json={**drive, 'name': 'Strict Corp', 'min_cgpa': 9.5})
    check(r.status_code == 201, 'second drive with a high CGPA bar')
    r = admin.call('POST', '/admin/companies', json={**drive, 'name': 'Bad', 'min_cgpa': 11})
    check(r.status_code == 400, 'invalid drive (CGPA above 10) refused')

    # --- Student signs up ------------------------------------------------------------------
    student = Client()
    form = {'college_id': mpc_id, 'username': 'riya_mpc', 'email': 'riya@student.example', 'password': 'student-pass-1',
            'name': 'Riya Sharma', 'roll_no': 'MPC2301', 'branch': 'CSE', 'cgpa': 7.4, 'backlogs': 0, 'phone': '9876543210'}
    r = student.call('POST', '/auth/register', json=form)
    check(r.status_code == 400, 'sign-up without accepting the terms is refused')
    r = student.call('POST', '/auth/register', json={**form, 'accept_terms': True})
    check(r.status_code == 201, f'student signs up with consent ({r.status_code} {r.text[:120]})')
    student.sync_csrf()
    r = student.call('POST', '/auth/register', json={**form, 'accept_terms': True, 'roll_no': 'MPC9999'})
    check(r.status_code == 400, 'duplicate username or email refused')

    profile = student.call('GET', '/student/profile').json()
    check(profile['academic_verified'] is False, 'self-registered student starts unverified')
    companies = student.call('GET', '/student/companies').json()
    acme_row = next(c for c in companies if c['id'] == acme)
    check(acme_row['is_eligible'] is False, 'unverified student cannot apply yet')
    check(student.call('POST', f'/student/apply/{acme}').status_code == 400, 'apply refused before verification')

    sid = next(s['id'] for s in admin.call('GET', '/admin/students?q=Riya').json()['items'])
    check(admin.call('POST', f'/admin/students/{sid}/verify').status_code == 200, 'admin verifies the student')

    # --- Profile: skills, resume, certifications ------------------------------------------
    check(student.call('PUT', '/student/skills', json={'skills': ['Python', 'SQL', 'Excel']}).status_code == 200,
          'student saves skills')
    pdf = tiny_pdf('Riya Sharma - Python SQL Flask projects - Diploma CSE')
    r = student.call('POST', '/student/resume', files={'file': ('riya.pdf', pdf, 'application/pdf')})
    check(r.status_code in (200, 201, 202), f'student uploads a resume PDF ({r.status_code} {r.text[:120]})')
    r = student.call('POST', '/student/resume', files={'file': ('evil.pdf', b'<script>alert(1)</script>', 'application/pdf')})
    check(r.status_code == 400, 'a fake PDF is refused')
    own = student.call('GET', '/student/resume/file')
    check(own.status_code == 200 and own.content.startswith(b'%PDF'), 'student can open their resume')
    r = student.call('POST', '/student/certifications', json={'name': 'NPTEL Python', 'issuer': 'NPTEL',
                                                               'credential_url': 'javascript:alert(1)'})
    check(r.status_code == 400, 'certificate link must be http(s)')
    r = student.call('POST', '/student/certifications', json={'name': 'NPTEL Python', 'issuer': 'NPTEL',
                                                               'credential_url': 'https://nptel.ac.in/x'})
    check(r.status_code == 201, 'student adds a certification')
    prof = admin.call('GET', f'/admin/students/{sid}/profile').json()
    check(any(c['name'] == 'NPTEL Python' for c in prof.get('certifications', [])), 'admin sees the certification')
    res = admin.call('GET', f'/admin/students/{sid}/resume')
    check(res.status_code == 200 and res.headers['Content-Type'].startswith('application/pdf'), 'admin opens the full resume')

    # --- Apply and move through the pipeline -------------------------------------------------
    companies = student.call('GET', '/student/companies').json()
    check(next(c for c in companies if c['id'] == acme)['is_eligible'] is True, 'verified student is eligible')
    check(all('score' in c for c in companies), 'every drive shows a match score')
    check(next(c for c in companies if c['name'] == 'Strict Corp')['is_eligible'] is False, 'CGPA bar is enforced')
    r = student.call('POST', f'/student/apply/{acme}')
    check(r.status_code in (200, 201), f'student applies ({r.status_code} {r.text[:120]})')
    check(student.call('POST', f'/student/apply/{acme}').status_code == 400, 'cannot apply twice')

    apps = admin.call('GET', '/admin/applications').json()
    app_id = next(a['id'] for a in apps['items'] if a['company_id'] == acme or a.get('company') == 'Acme Systems'
                  or a.get('company_name') == 'Acme Systems')
    check(admin.call('POST', f'/admin/applications/{app_id}/status', json={'status': 'Offered'}).status_code == 400,
          'cannot skip straight from Applied to Offered')
    for status in ('Shortlisted', 'Interview', 'Offered'):
        r = admin.call('POST', f'/admin/applications/{app_id}/status', json={'status': status, 'note': 'e2e'})
        check(r.status_code == 200, f'admin moves the application to {status}')
    note = wait_for(lambda: student.call('GET', '/notifications').json(), 'notifications')
    check(len(note.get('items', note) if isinstance(note, dict) else note) > 0, 'student is notified of updates')
    r = student.call('POST', f'/student/applications/{app_id}/respond', json={'status': 'Accepted'})
    check(r.status_code == 200, 'student accepts the offer')
    check(student.call('POST', f'/student/applications/{app_id}/respond', json={}).status_code == 400,
          'empty offer response refused cleanly (no server error)')
    timeline = student.call('GET', f'/student/applications/{app_id}/timeline').json()
    check(len(timeline) >= 5, 'application timeline records every step')
    check(admin.call('GET', '/admin/results').status_code == 200, 'results page loads')
    check(admin.call('GET', f'/admin/companies/{acme}/candidates').status_code == 200, 'drive candidates load')

    # --- Mock interview (rule-based without an AI key) -----------------------------------------
    r = student.call('POST', '/student/interviews', json={'round_type': 'technical', 'count': 3})
    check(r.status_code == 202, 'mock interview starts')
    iv = r.json()['id']
    ready = wait_for(lambda: (lambda s: s if s.get('questions') and s['status'] not in ('pending', 'generating') else None)(
        student.call('GET', f'/student/interviews/{iv}').json()), 'interview questions')
    for q in ready['questions']:
        student.call('PUT', f'/student/interviews/{iv}/answers/{q["id"]}',
                     json={'answer': 'I built a Flask and SQL project, measured results and fixed bugs.', 'time_taken_s': 40})
    check(student.call('POST', f'/student/interviews/{iv}/submit').status_code == 202, 'mock interview submitted')
    done = wait_for(lambda: (lambda s: s if s['status'] in ('completed', 'failed') else None)(
        student.call('GET', f'/student/interviews/{iv}').json()), 'interview scoring')
    check(done['status'] == 'completed' and done['overall_score'] is not None, 'mock interview scored by the worker')

    # --- Background CSV import -----------------------------------------------------------------
    csv = ('username,email,name,roll_no,branch,cgpa,backlogs,password\n'
           'amit_mpc,amit@student.example,Amit Verma,MPC2302,ECE,6.8,1,student-pass-2\n')
    r = admin.call('POST', '/admin/students/import', files={'file': ('batch.csv', csv, 'text/csv')})
    check(r.status_code == 202, 'CSV import queued')
    job = r.json()['id']
    status = wait_for(lambda: (lambda s: s if s in ('succeeded', 'failed') else None)(
        admin.call('GET', f'/admin/imports/{job}').json()['status']), 'the import')
    check(status == 'succeeded', 'worker imports students from CSV')
    amit = Client()
    check(amit.login('amit_mpc', 'student-pass-2').status_code == 200, 'imported student signs in')
    check(amit.call('GET', '/student/profile').json()['academic_verified'] is True, 'admin-imported students are verified')

    # --- Tenant isolation ----------------------------------------------------------------------
    other = Client()
    check(other.login('oth_admin', 'admin-pass-123').status_code == 200, 'other college admin signs in')
    check(other.call('GET', '/admin/students').json()['items'] == [], 'other college sees none of our students')
    check(other.call('GET', f'/admin/students/{sid}/profile').status_code == 404, "other college cannot open our student")
    check(other.call('GET', f'/admin/students/{sid}/resume').status_code == 404, "other college cannot open our resume")
    check(other.call('POST', f'/admin/applications/{app_id}/status', json={'status': 'Rejected'}).status_code == 404,
          "other college cannot change our applications")
    check(amit.call('GET', '/admin/students').status_code == 403, 'students cannot use admin pages')

    # --- Account security --------------------------------------------------------------------
    stolen = Client()
    stolen.cookies.update(student.cookies)
    stolen.sync_csrf()
    check(stolen.call('GET', '/auth/me').status_code == 200, 'copied session works before sign-out')
    r = student.call('POST', '/auth/password', json={'current_password': 'student-pass-1', 'new_password': 'student-pass-9'})
    check(r.status_code == 200, f'student changes password ({r.status_code} {r.text[:100]})')
    check(stolen.call('GET', '/auth/me').status_code == 401, 'password change signs out other sessions')
    check(student.call('GET', '/auth/me').status_code == 200, 'the device that changed it stays signed in')
    check(Client().login('riya_mpc', 'student-pass-1').status_code == 401, 'old password no longer works')
    check(student.call('POST', '/auth/logout').status_code == 200, 'sign-out')
    check(student.call('GET', '/auth/me').json().get('authenticated') is False, 'signed out for real')
    check(stolen.call('GET', '/student/profile').status_code == 401, 'copied session still refused after sign-out')
    check(student.login('riya_mpc', 'student-pass-9').status_code == 200, 'new password works')

    export = student.call('GET', '/student/my-data')
    check(export.status_code == 200 and export.json()['profile']['name'] == 'Riya Sharma', 'student downloads their data')
    check(student.call('DELETE', '/student/account', json={'password': 'nope'}).status_code in (400, 401, 403),
          'account deletion needs the password')
    check(student.call('DELETE', '/student/account', json={'password': 'student-pass-9'}).status_code == 200,
          'student deletes their account')
    check(Client().login('riya_mpc', 'student-pass-9').status_code == 401, 'deleted account cannot sign in')
    check(admin.call('GET', '/admin/students?q=Riya').json()['items'] == [], 'deleted student is gone for the admin')

    # --- Brute force is slowed down -------------------------------------------------------------
    codes = [Client().login('mpc_admin', f'guess-{i}').status_code for i in range(10)]
    check(429 in codes, 'repeated wrong passwords are rate-limited')

    # --- Realtime ---------------------------------------------------------------------------------
    r = requests.get(f'{BASE}/api/socket.io/?EIO=4&transport=polling', timeout=T)
    check(r.status_code == 200 and r.text.startswith('0{'), 'Socket.IO handshake answers')

    print(f'\nEnd-to-end test passed: {passed} checks.')


def _healthy():
    try:
        return requests.get(f'{BASE}/api/health', timeout=5).ok
    except requests.RequestException:
        return False


if __name__ == '__main__':
    main()
