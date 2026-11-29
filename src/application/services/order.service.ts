import { Order } from '@/application/domain/order';
import { NotFoundError, ValidationError } from '@/application/errors/error';
import type { BuyerRepository } from '@/application/repositories/buyer.repository';
import type { OrderRepository } from '@/application/repositories/order.repository';
import type { ProductRepository } from '@/application/repositories/product.repository';
import type { SellerRepository } from '@/application/repositories/seller.repository';
import type { IPurchaseTransaction } from '../ITransactions';

export interface CreateOrderInput {
  buyer_id: string;
  seller_id: string;
  product_ids: string[];
}

export class OrderService {
  constructor(
    private orderRepository: OrderRepository,
    private purchaseTransaction: IPurchaseTransaction,
  ) {}

  async createOrder({
    buyer_id,
    seller_id,
    product_ids,
  }: CreateOrderInput): Promise<string> {
    const order = Order.create(buyer_id, product_ids, seller_id);

    await this.purchaseTransaction.execute(async (repositories) => {
      const buyer = await repositories.buyerRepository.findById(buyer_id);
      if (!buyer) {
        throw new NotFoundError();
      }
      const seller = await repositories.sellerRepository.findById(seller_id);
      if (!seller) {
        throw new NotFoundError();
      }

      for (const product_id of [...product_ids].sort()) {
        // assim n modifica o original no sort, apenas na hora de realizar o for
        const product =
          await repositories.productRepository.findById(product_id);
        if (!product) {
          throw new NotFoundError();
        }

        product.purchase(seller_id, 1);
        buyer.decreaseBalance(product.price);
        seller.increaseBalance(product.price);

        const updatedProduct = await repositories.productRepository.update(
          product.id,
          {
            stockQuantity: product.stockQuantity,
          },
        );
        if (!updatedProduct) {
          throw new NotFoundError();
        }
      }

      const updatedBuyer = await repositories.buyerRepository.update(buyer.id, {
        balance: buyer.balance,
      });
      const updatedSeller = await repositories.sellerRepository.update(
        seller.id,
        {
          balance: seller.balance,
        },
      );

      if (!updatedBuyer || !updatedSeller) {
        throw new NotFoundError();
      }

      await repositories.orderRepository.create(order);
    });

    return order.id;
  }

  findOrderById(id: string): Promise<Order | null> {
    return this.orderRepository.findById(id);
  }

  listOrders(): Promise<Order[]> {
    return this.orderRepository.findAll();
  }
}
