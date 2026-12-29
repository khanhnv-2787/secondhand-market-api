import { Test } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { Post } from '../posts/post.entity';
import { PostStatus } from '../posts/post-status.enum';
import { Order } from './order.entity';
import { OrderStatus } from './order-status.enum';
import { OrdersService } from './orders.service';

const SELLER = 'nguoi-ban';
const BUYER = 'nguoi-mua';

describe('OrdersService.place', () => {
  const m = {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    existsBy: jest.fn(),
    create: jest.fn((_entity: unknown, data: Partial<Order>) => ({ ...data })),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
  };
  const dataSource = {
    transaction: jest.fn((cb: (manager: EntityManager) => unknown) =>
      cb(m as unknown as EntityManager),
    ),
  };
  let service: OrdersService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [OrdersService, { provide: DataSource, useValue: dataSource }],
    }).compile();

    service = moduleRef.get(OrdersService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    m.existsBy.mockResolvedValue(false);
  });

  const postFound = (overrides: Partial<Post> = {}) => {
    const post = {
      id: 'p1',
      sellerId: SELLER,
      price: 1500000,
      status: PostStatus.Available,
      ...overrides,
    } as Post;
    m.findOne.mockResolvedValue(post);
    return post;
  };

  it('người mua trùng người bán ném QT1_SELF_PURCHASE, không ghi gì', async () => {
    postFound();

    await expect(service.place('p1', SELLER)).rejects.toMatchObject({
      response: { code: 'QT1_SELF_PURCHASE' },
    });
    expect(m.save).not.toHaveBeenCalled();
  });

  it('tin không ở available ném QT2_NOT_AVAILABLE', async () => {
    postFound({ status: PostStatus.Reserved });

    await expect(service.place('p1', BUYER)).rejects.toMatchObject({
      response: { code: 'QT2_NOT_AVAILABLE' },
    });
    expect(m.save).not.toHaveBeenCalled();
  });

  it('tin không tồn tại ném POST_NOT_FOUND', async () => {
    m.findOne.mockResolvedValue(null);

    await expect(service.place('khong-co', BUYER)).rejects.toMatchObject({
      response: { code: 'POST_NOT_FOUND' },
    });
    expect(m.save).not.toHaveBeenCalled();
  });

  it('đặt mua thành công: đơn pending, amount bằng giá tin, tin chuyển reserved', async () => {
    const post = postFound();

    const order = await service.place('p1', BUYER);

    expect(order).toMatchObject({
      postId: 'p1',
      buyerId: BUYER,
      amount: 1500000,
      status: OrderStatus.Pending,
    });
    expect(post.status).toBe(PostStatus.Reserved);
    expect(m.save).toHaveBeenCalledWith(post);
  });

  it('tin đã có đơn đang hoạt động ném QT3_ORDER_EXISTS', async () => {
    postFound();
    m.existsBy.mockResolvedValue(true);

    await expect(service.place('p1', BUYER)).rejects.toMatchObject({
      response: { code: 'QT3_ORDER_EXISTS' },
    });
    expect(m.save).not.toHaveBeenCalled();
  });

  it('nạp tin kèm khoá pessimistic_write', async () => {
    postFound();

    await service.place('p1', BUYER);

    expect(m.findOne).toHaveBeenCalledWith(Post, {
      where: { id: 'p1' },
      lock: { mode: 'pessimistic_write' },
    });
  });
});
