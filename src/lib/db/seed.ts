import { prisma } from './prisma';
import { hashPassword } from '../auth/password';
import { bootstrapAdmin } from '../auth/bootstrap';

async function main() {
  console.log('🌱 Starting database seed for Univer Admin & Access Control...');

  // 1. Ensure Admin User
  await bootstrapAdmin();

  // 2. Sample Roles
  const salesRole = await prisma.role.upsert({
    where: { name: 'Sales Manager' },
    update: {},
    create: {
      name: 'Sales Manager',
      description: 'Access to sales forecasts, pipelines, and revenue spreadsheets',
      status: 'ACTIVE',
    },
  });

  const opsRole = await prisma.role.upsert({
    where: { name: 'Operations Lead' },
    update: {},
    create: {
      name: 'Operations Lead',
      description: 'Access to operational logs, inventory, and resource allocation',
      status: 'ACTIVE',
    },
  });

  console.log('✓ Seeded roles: Sales Manager, Operations Lead');

  // 3. Sample Employee
  const empPasswordHash = await hashPassword('EmployeePass123!');
  const employee = await prisma.user.upsert({
    where: { username: 'rahul.sales' },
    update: {},
    create: {
      name: 'Rahul Sharma',
      username: 'rahul.sales',
      employeeId: 'EMP-001',
      passwordHash: empPasswordHash,
      systemRole: 'EMPLOYEE',
      status: 'ACTIVE',
      mustChangePassword: false,
    },
  });

  // Assign role to employee
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: employee.id, roleId: salesRole.id } },
    update: {},
    create: {
      userId: employee.id,
      roleId: salesRole.id,
    },
  });

  console.log('✓ Seeded sample employee: rahul.sales');

  // 4. Sample Workspace
  let workspace = await prisma.workspace.findFirst({ where: { name: 'Executive Sales Workspace' } });
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: 'Executive Sales Workspace',
        description: 'Q3 & Q4 Financial and Sales spreadsheets',
        status: 'ACTIVE',
      },
    });
  }

  // Grant role access to workspace
  await prisma.workspaceMembership.upsert({
    where: { roleId_workspaceId: { roleId: salesRole.id, workspaceId: workspace.id } },
    update: {},
    create: {
      roleId: salesRole.id,
      workspaceId: workspace.id,
    },
  });

  console.log('✓ Seeded Executive Sales Workspace');
  console.log('🎉 Seeding completed successfully!');
}

main()
  .catch(e => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
