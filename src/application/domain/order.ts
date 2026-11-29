import { v4 as uuidv4 } from 'uuid';
import { ValidationError } from '../errors/error';
import { validateRequiredText } from '@/application/helpers/validation';

export class Order {
  public readonly product_ids: readonly string[];

  constructor(
    public readonly id: string,
    public readonly buyer_id: string,
    product_ids: readonly string[],
    public readonly seller_id: string,
  ) {
    validateRequiredText(id, 'Order id');
    validateRequiredText(buyer_id, 'Buyer id');
    validateRequiredText(seller_id, 'Seller id');
    if (!Array.isArray(product_ids) || product_ids.length === 0) {
      throw new ValidationError('Order must contain at least one product.');
    }
    for (const productId of product_ids) {
      validateRequiredText(productId, 'Product id');
    }
    this.product_ids = Object.freeze([...product_ids]);
  }

  static create(
    buyer_id: string,
    product_ids: readonly string[],
    seller_id: string,
  ): Order {
    return new Order(uuidv4(), buyer_id, product_ids, seller_id);
  }
}
