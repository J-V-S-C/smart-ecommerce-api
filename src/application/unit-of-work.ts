import type { BuyerRepository } from '@/application/repositories/buyer.repository';
import type { OrderRepository } from '@/application/repositories/order.repository';
import type { ProductRepository } from '@/application/repositories/product.repository';
import type { SellerRepository } from '@/application/repositories/seller.repository';

export interface TransactionRepositories {
  productRepository: ProductRepository;
  sellerRepository: SellerRepository;
  buyerRepository: BuyerRepository;
  orderRepository: OrderRepository;
}

export interface UnitOfWork {
  execute<T>(
    operation: (repositories: TransactionRepositories) => Promise<T>,
  ): Promise<T>;
}
