import type { BuyerRepository } from '@/application/repositories/buyer.repository';
import type { OrderRepository } from '@/application/repositories/order.repository';
import type { ProductRepository } from '@/application/repositories/product.repository';
import type { SellerRepository } from '@/application/repositories/seller.repository';

export interface PurchaseTransactionRepositories {
  productRepository: ProductRepository;
  sellerRepository: SellerRepository;
  buyerRepository: BuyerRepository;
  orderRepository: OrderRepository;
}

export interface IPurchaseTransaction {
  execute(
    operation: (repositories: PurchaseTransactionRepositories) => Promise<void>,
  ): Promise<void>;
}
