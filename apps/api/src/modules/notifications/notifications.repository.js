import { prisma } from '../../config/prisma.js';

export class NotificationsRepository {
  async list({ recipientId, unreadOnly, category, limit, cursor }) {
    const where = {
      recipientId,
      ...(unreadOnly ? { readAt: null } : {}),
      ...(category ? { category } : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.createdAt);
      where.OR = [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: cursor.id } },
      ];
    }

    return prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
  }

  async findById(id) {
    return prisma.notification.findUnique({ where: { id } });
  }

  async markRead(id, readAt) {
    return prisma.notification.update({
      where: { id },
      data: { readAt },
    });
  }

  async markAllRead(recipientId, readAt) {
    const res = await prisma.notification.updateMany({
      where: { recipientId, readAt: null },
      data: { readAt },
    });
    return res.count;
  }

  async create(data, tx = prisma) {
    return tx.notification.create({ data });
  }
}
