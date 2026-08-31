import { PrismaClient } from '@prisma/client';
import fs from 'fs';

const prisma = new PrismaClient();

async function main() {
	console.log('Seeding data for load test...');
	
	// Create a teacher
	const userTeacher = await prisma.user.create({
		data: {
			fullName: 'Load Test Teacher',
			role: 'TEACHER',
			email: 'teacher.loadtest@example.com'
		}
	});
	
	const teacherProfile = await prisma.teacherProfile.create({
		data: {
			userId: userTeacher.id,
			timezone: 'UTC'
		}
	});

	// Create 5 class sessions
	const classIds = [];
	for (let i = 0; i < 5; i++) {
		const session = await prisma.classSession.create({
			data: {
				title: `Load Test Class ${i}`,
				teacherId: teacherProfile.id,
				scheduledStartTime: new Date(),
				scheduledEndTime: new Date(Date.now() + 60 * 60 * 1000),
				createdById: userTeacher.id
			}
		});
		classIds.push(session.id);
	}

	// Create 100 students
	const students = [];
	for (let i = 0; i < 100; i++) {
		const userStudent = await prisma.user.create({
			data: {
				fullName: `Load Test Student ${i}`,
				role: 'STUDENT',
				email: `student.loadtest.${i}@example.com`
			}
		});
		
		const studentProfile = await prisma.studentProfile.create({
			data: {
				userId: userStudent.id,
				timezone: 'UTC'
			}
		});
		
		// Assign randomly to one of the 5 classes
		const randomClassId = classIds[Math.floor(Math.random() * classIds.length)];
		students.push({
			studentId: studentProfile.id,
			classSessionId: randomClassId
		});
	}

	// Write to JSON file for k6
	fs.writeFileSync('./tests/load/test-data.json', JSON.stringify(students, null, 2));
	console.log('Successfully created test-data.json with 100 student-class pairs.');
}

main()
	.catch(e => {
		console.error(e);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
