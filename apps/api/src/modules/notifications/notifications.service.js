import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { NotificationsRepository } from './notifications.repository.js';

function mapNotification(row) {
  return {
    id: row.id,
    recipientId: row.recipientId,
    category: row.category,
    title: row.title,
    body: row.body,
    payload: row.payload,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    deliveryState: row.deliveryState,
    createdAt: row.createdAt.toISOString(),
  };
}

export class NotificationService {
  constructor(repo = new NotificationsRepository()) {
    this.repo = repo;
  }

  async list(userId, query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.repo.list({
      recipientId: userId,
      unreadOnly: query.unreadOnly,
      category: query.category,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapNotification),
      nextCursor,
    };
  }

  async markRead(userId, notificationId) {
    const existing = await this.repo.findById(notificationId);
    if (!existing || existing.recipientId !== userId) {
      throw AppError.notFound('Notification not found');
    }

    if (existing.readAt) {
      return mapNotification(existing);
    }

    const updated = await this.repo.markRead(notificationId, new Date());
    return mapNotification(updated);
  }

  async markAllRead(userId) {
    const updatedCount = await this.repo.markAllRead(userId, new Date());
    return { updatedCount };
  }

  async createInApp({ recipientId, category, title, body, payload = {}, deliveryState = 'DELIVERED' }, tx) {
    const created = await this.repo.create(
      {
        recipientId,
        category,
        title,
        body,
        payload,
        deliveryState,
      },
      tx,
    );
    return mapNotification(created);
  }
}
