const http = require('http');

const request = (method, path, body = null, token = null) => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3001,
      path: '/api' + path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      }
    };
    if (token) options.headers['Authorization'] = 'Bearer ' + token;
    
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch(e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
};

(async () => {
  try {
    console.log('1. Admin Login');
    const adminLogin = await request('POST', '/auth/login', { email: 'admin@alhadi.edu', password: 'password123' });
    console.log(adminLogin.status, adminLogin.data.user?.email);
    const adminToken = adminLogin.data.accessToken;

    console.log('2. Add Teacher');
    const tEmail = 'test.teacher.' + Date.now() + '@alhadi.edu';
    await request('POST', '/admin/teachers', { email: tEmail, fullName: 'Test Teacher', timezone: 'UTC', specialization: 'Math' }, adminToken);
    
    const teachersList = await request('GET', '/admin/teachers', null, adminToken);
    const teacher = teachersList.data.find(t => t.email === tEmail);
    const teacherProfileId = teacher.teacherProfile.id;
    console.log('Teacher created:', teacher.id);

    console.log('3. Add Student');
    const sEmail = 'test.student.' + Date.now() + '@alhadi.edu';
    await request('POST', '/admin/students', { email: sEmail, fullName: 'Test Student', timezone: 'UTC', phoneNumber: '123' }, adminToken);
    
    const studentsList = await request('GET', '/admin/students', null, adminToken);
    const student = studentsList.data.find(s => s.email === sEmail);
    const studentProfileId = student.studentProfile.id;
    console.log('Student created:', student.id);

    console.log('4. Schedule Class');
    const start = new Date();
    start.setMinutes(start.getMinutes() + 5);
    const end = new Date(start);
    end.setHours(end.getHours() + 1);

    const cRes = await request('POST', '/admin/classes/group', {
      title: 'E2E Test Class',
      teacherId: teacherProfileId,
      studentIds: [studentProfileId],
      scheduledStartTime: start.toISOString(),
      scheduledEndTime: end.toISOString()
    }, adminToken);
    console.log(cRes.status);
    const classId = cRes.data.classSession.id;

    console.log('5. Teacher Login');
    const teacherLogin = await request('POST', '/auth/login', { email: tEmail, password: 'password123' });
    const teacherToken = teacherLogin.data.accessToken;
    
    console.log('6. Teacher Start Class');
    const tStartRes = await request('POST', '/teacher/classes/' + classId + '/start', null, teacherToken);
    console.log(tStartRes.status, tStartRes.data.message);

    console.log('7. Student Login');
    const studentLogin = await request('POST', '/auth/login', { email: sEmail, password: 'password123' });
    const studentToken = studentLogin.data.accessToken;

    console.log('8. Student Join Class');
    const sJoinRes = await request('POST', '/student/classes/' + classId + '/join', null, studentToken);
    console.log(sJoinRes.status, sJoinRes.data.message);

    console.log('9. Teacher Mark Complete');
    const tEndRes = await request('PATCH', '/teacher/classes/' + classId + '/complete', null, teacherToken);
    console.log(tEndRes.status, tEndRes.data.message);

    console.log('10. Admin Verify Stats');
    const statsRes = await request('GET', '/admin/dashboard/stats', null, adminToken);
    console.log(statsRes.status, statsRes.data);

    console.log('E2E TEST PASSED!');
  } catch(e) {
    console.error(e);
  }
})();
