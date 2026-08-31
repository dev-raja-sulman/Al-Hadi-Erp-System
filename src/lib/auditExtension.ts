import { PrismaClient } from '@prisma/client';

/**
 * A Prisma Client Extension that automatically writes to `audit_logs`
 * whenever a CREATE, UPDATE, or DELETE happens on any model.
 * 
 * @param prisma The base Prisma Client instance
 * @param actorId The ID of the user performing the action (usually extracted from session/locals)
 * @returns An extended Prisma Client
 */
export function withAuditLog(prisma: PrismaClient, actorId: string | null) {
  return prisma.$extends({
    name: 'AuditLogTracker',
    query: {
      // Apply to all models
      $allModels: {
        async create({ model, args, query }) {
          // Execute the actual query
          const result = await query(args);
          
          // Log the action if we have a known actor
          if (actorId && model !== 'AuditLog') {
            await prisma.auditLog.create({
              data: {
                actorId,
                actionType: 'CREATE',
                targetTable: model,
                targetId: (result as any).id || 'UNKNOWN_ID',
                changes: args.data as any,
              },
            });
          }
          
          return result;
        },
        
        async update({ model, args, query }) {
          const result = await query(args);
          
          if (actorId && model !== 'AuditLog') {
            await prisma.auditLog.create({
              data: {
                actorId,
                actionType: 'UPDATE',
                targetTable: model,
                targetId: (result as any).id || 'UNKNOWN_ID',
                changes: args.data as any,
              },
            });
          }
          
          return result;
        },

        async delete({ model, args, query }) {
          const result = await query(args);
          
          if (actorId && model !== 'AuditLog') {
            await prisma.auditLog.create({
              data: {
                actorId,
                actionType: 'DELETE',
                targetTable: model,
                targetId: (result as any).id || 'UNKNOWN_ID',
                // Store the deleted record's final state as the payload
                changes: result as any,
              },
            });
          }
          
          return result;
        },
      },
    },
  });
}

// ------------------------------------------------------------------
// USAGE EXAMPLE (SvelteKit Action or Express Route):
// ------------------------------------------------------------------
/*
  import { PrismaClient } from '@prisma/client';
  import { withAuditLog } from '$lib/auditExtension';

  const basePrisma = new PrismaClient();

  export const actions = {
    createClass: async ({ request, locals }) => {
      // 1. Get current logged in user (e.g. from session)
      const actorId = locals.user.id; 
      
      // 2. Instantiate the extended client for this specific request
      const prisma = withAuditLog(basePrisma, actorId);

      // 3. Any action using this `prisma` instance automatically writes to `audit_logs`!
      const newClass = await prisma.classSession.create({
        data: {
          title: "Advanced Math",
          teacherId: "teacher-123",
          createdById: actorId,
          scheduledStartTime: new Date(),
          scheduledEndTime: new Date(),
        }
      });
      
      // Behind the scenes, an AuditLog was just created pointing to `newClass.id` 
      // without writing any manual tracking code here.
      return newClass;
    }
  }
*/
