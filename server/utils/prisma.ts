import { PrismaClient } from '@prisma/client'

// Єдиний екземпляр клієнта Prisma (авто-імпорт у server/)
export const prisma = new PrismaClient()
