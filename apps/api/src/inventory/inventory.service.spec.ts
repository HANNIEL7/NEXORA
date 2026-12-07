jest.mock('@nestjs/common', () => ({
  BadRequestException: class BadRequestException extends Error {},
  Injectable: () => (target: Function) => target,
  NotFoundException: class NotFoundException extends Error {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));
jest.mock('../database/entities', () => ({
  Product: class Product {},
  PurchaseOrder: class PurchaseOrder {},
}));
jest.mock('../forecast/forecast.service', () => ({
  ForecastService: class ForecastService {},
}));

import type { Repository } from 'typeorm';
import { Product, PurchaseOrder } from '../database/entities';
import { ForecastService } from '../forecast/forecast.service';
import { InventoryService } from './inventory.service';

describe('InventoryService forecast cache', () => {
  const businessId = 'business-1';
  const productId = 'product-1';
  const invalidate = jest.fn();
  const getRows = jest.fn();
  const findProduct = jest.fn();
  const saveProduct = jest.fn();
  const findOrder = jest.fn();
  const saveOrder = jest.fn();

  const product = (overrides: Partial<Product> = {}) => Object.assign(new Product(), {
    id: productId,
    sku: 'sku-1',
    name: 'Produto',
    brand: 'Marca',
    category: 'Mercearia',
    unit: 'un',
    currentStock: 10,
    minStock: 2,
    price: 5,
    cost: 3,
    leadTimeDays: 2,
    inTransit: 0,
    businessId,
    ...overrides,
  });

  const order = () => Object.assign(new PurchaseOrder(), {
    id: 'order-1',
    productId,
    businessId,
    quantity: 4,
    status: 'pendente',
  });

  let service: InventoryService;

  beforeEach(() => {
    jest.clearAllMocks();
    findProduct.mockResolvedValue(product());
    saveProduct.mockImplementation(async (value: Product) => value);
    findOrder.mockResolvedValue(order());
    saveOrder.mockImplementation(async (value: PurchaseOrder) => value);
    getRows.mockResolvedValue([{ productId, suggestedOrder: 4 }]);

    service = new InventoryService(
      { findOne: findProduct, save: saveProduct } as unknown as Repository<Product>,
      { findOne: findOrder, save: saveOrder } as unknown as Repository<PurchaseOrder>,
      { invalidate, getRows } as unknown as ForecastService,
    );
  });

  it('invalidates cached rows after recording an inventory count', async () => {
    await service.count(businessId, productId, 6);

    expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ currentStock: 6 }));
    expect(invalidate).toHaveBeenCalledWith(businessId);
  });

  it('invalidates cached rows after creating a replenishment order', async () => {
    await service.replenish(businessId, productId, 4);

    expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ inTransit: 4 }));
    expect(invalidate).toHaveBeenCalledWith(businessId);
  });

  it('invalidates cached rows after receiving a replenishment order', async () => {
    const pending = order();
    findOrder.mockResolvedValue(pending);

    await service.receiveOrder(businessId, pending.id);

    expect(saveProduct).toHaveBeenCalledWith(expect.objectContaining({ currentStock: 14, inTransit: 0 }));
    expect(invalidate).toHaveBeenCalledWith(businessId);
  });
});
