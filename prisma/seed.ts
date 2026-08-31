import { PrismaClient, Role, ClassStatus } from '@prisma/client';
import { addDays, subDays, addHours, startOfDay } from 'date-fns';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Cleaning database...');
  // Delete in reverse order of dependencies to avoid foreign key constraints
  await prisma.classStudent.deleteMany();
  await prisma.classSession.deleteMany();
  await prisma.studentTeacher.deleteMany();
  await prisma.teacherProfile.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.user.deleteMany();
  
  console.log('Database cleaned.');

  const hashedPassword = await bcrypt.hash('password123', 10);

  // 1. Create Admin
  const admin = await prisma.user.create({
    data: {
      email: 'admin@alhadi.edu',
      fullName: 'System Admin',
      role: Role.ADMIN,
      passwordHash: hashedPassword,
    },
  });
  console.log('Admin created.');

  // 2. Create Teachers (5 with different timezones)
  const teacherTimezones = [
    'America/New_York',
    'Europe/London',
    'Asia/Dubai',
    'Asia/Karachi',
    'Australia/Sydney',
  ];
  
  const teachers = [];
  for (let i = 0; i < 5; i++) {
    const teacher = await prisma.user.create({
      data: {
        email: `teacher${i + 1}@alhadi.edu`,
        fullName: `Teacher ${i + 1}`,
        role: Role.TEACHER,
        passwordHash: hashedPassword,
        teacherProfile: {
          create: {
            specialization: 'Islamic Studies',
            timezone: teacherTimezones[i],
          },
        },
      },
      include: { teacherProfile: true },
    });
    teachers.push(teacher);
  }
  console.log('5 Teachers created.');

  // 3. Create Students (20 students in specific timezones)
  const studentTimezones = [
    { country: 'Saudi Arabia', tz: 'Asia/Riyadh' },
    { country: 'UAE', tz: 'Asia/Dubai' },
    { country: 'Pakistan', tz: 'Asia/Karachi' },
    { country: 'UK', tz: 'Europe/London' },
    { country: 'USA', tz: 'America/New_York' },
  ];

  const students = [];
  for (let i = 0; i < 20; i++) {
    const tzInfo = studentTimezones[i % 5];
    const student = await prisma.user.create({
      data: {
        email: `student${i + 1}@alhadi.edu`,
        fullName: `Student ${i + 1}`,
        role: Role.STUDENT,
        passwordHash: hashedPassword,
        studentProfile: {
          create: {
            phoneNumber: `+123456789${i.toString().padStart(2, '0')}`,
            country: tzInfo.country,
            timezone: tzInfo.tz,
          },
        },
      },
      include: { studentProfile: true },
    });
    students.push(student);
  }
  console.log('20 Students created.');

  // 4. Assign students to teachers
  const subjects = ['Quranic Recitation', 'Fiqh', 'Islamic History', 'Arabic Language'];
  for (let i = 0; i < students.length; i++) {
    const studentProfileId = students[i].studentProfile!.id;
    // Distribute students evenly among teachers
    const teacherProfileId = teachers[i % 5].teacherProfile!.id;
    const subject = subjects[i % subjects.length];
    
    await prisma.studentTeacher.create({
      data: {
        studentId: studentProfileId,
        teacherId: teacherProfileId,
        subject: subject,
      },
    });
  }
  console.log('Students assigned to teachers.');

  // 5. Create 30 Sample Classes spread across last 2 weeks and next 2 weeks
  const today = new Date();
  
  for (let i = 0; i < 30; i++) {
    // Select a random teacher
    const teacherIndex = i % teachers.length;
    const teacher = teachers[teacherIndex];
    
    // Half in the past, half in the future
    const isPast = i < 15; 
    
    let scheduledStartTime;
    if (isPast) {
      // 1 to 14 days ago
      const daysAgo = Math.floor(Math.random() * 14) + 1;
      const hoursOffset = Math.floor(Math.random() * 8) + 9; // 9 AM to 5 PM
      scheduledStartTime = addHours(subDays(startOfDay(today), daysAgo), hoursOffset);
    } else {
      // 1 to 14 days in the future
      const daysAhead = Math.floor(Math.random() * 14) + 1;
      const hoursOffset = Math.floor(Math.random() * 8) + 9; // 9 AM to 5 PM
      scheduledStartTime = addHours(addDays(startOfDay(today), daysAhead), hoursOffset);
    }
    
    const scheduledEndTime = addHours(scheduledStartTime, 1);
    
    let status = ClassStatus.SCHEDULED;
    if (isPast) {
      const rand = Math.random();
      if (rand < 0.7) status = ClassStatus.COMPLETED; // 70% completed
      else if (rand < 0.9) status = ClassStatus.MISSED; // 20% missed
      else status = ClassStatus.CANCELLED; // 10% cancelled
    }

    // Get students assigned to this teacher to add them to the class
    const studentTeachers = await prisma.studentTeacher.findMany({
      where: { teacherId: teacher.teacherProfile!.id },
    });
    
    // Pick 1 to 3 students for the class
    const numStudents = Math.min(studentTeachers.length, Math.floor(Math.random() * 3) + 1);
    const selectedStudents = studentTeachers.slice(0, numStudents);
    
    await prisma.classSession.create({
      data: {
        title: `Class Session ${i + 1}`,
        teacherId: teacher.teacherProfile!.id,
        scheduledStartTime,
        scheduledEndTime,
        status,
        createdById: admin.id,
        googleMeetLink: 'https://meet.google.com/abc-defg-hij',
        students: {
          create: selectedStudents.map((st) => {
            const isCompleted = isPast && status === ClassStatus.COMPLETED;
            // Introduce some random absences even in completed classes
            const attended = isCompleted && Math.random() > 0.1;
            
            return {
              studentId: st.studentId,
              attendance: attended ? 'PRESENT' : 'ABSENT',
              durationMinutes: attended ? 60 : 0,
              joinedAt: attended ? scheduledStartTime : null,
              leftAt: attended ? scheduledEndTime : null,
            };
          }),
        },
      },
    });
  }
  console.log('30 Sample Classes created.');
  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
