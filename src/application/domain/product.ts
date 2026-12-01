import { v4 as uuidv4 } from 'uuid';
import { validateRequiredText } from '@/application/helpers/validation';
import { MAX_MONEY_CENTS } from '@/application/moneyMaxLimit';
import { ValidationError } from '../errors/error';

export type ProductProps = {
  name: string;
  description: string;
  category: string;
  price: number;
  stockQuantity?: number;
  isPublished?: boolean;
  imageURLs?: string[];
  brand?: string;
  sellerId: string;
};
export class Product {
  private _imageURLs: string[];

  constructor(
    public readonly id: string,
    private _name: string,
    public description: string,
    private _category: string,
    private _price: number,
    private _isPublished: boolean = false,
    imageURLs: readonly string[] = [],
    public brand: string = '',
    private _stockQuantity: number = 0,
    public readonly sellerId: string,
  ) {
    validateRequiredText(id, 'Product id');
    validateRequiredText(sellerId, 'Seller id');
    validateRequiredText(_name, 'Product name');
    validateRequiredText(_category, 'Category');
    Product.validatePrice(_price);
    Product.validateStockQuantity(_stockQuantity);
    if (typeof _isPublished !== 'boolean') {
      throw new ValidationError('Publication status must be a boolean.');
    }
    this._name = _name.trim();
    this._category = _category.trim();
    this._imageURLs = [...imageURLs];
  }

  get name(): string {
    return this._name;
  }

  get category(): string {
    return this._category;
  }

  get imageURLs(): string[] {
    return [...this._imageURLs];
  }

  get price(): number {
    return this._price;
  }

  get isPublished(): boolean {
    return this._isPublished;
  }

  get stockQuantity(): number {
    return this._stockQuantity;
  }

  rename(name: string): void {
    validateRequiredText(name, 'Product name');
    this._name = name.trim();
  }

  changeCategory(category: string): void {
    validateRequiredText(category, 'Category');
    this._category = category.trim();
  }

  changeImages(imageURLs: readonly string[]): void {
    this._imageURLs = [...imageURLs];
  }

  changePrice(price: number): void {
    Product.validatePrice(price);
    this._price = price;
  }

  changeStockQuantity(stockQuantity: number): void {
    Product.validateStockQuantity(stockQuantity);
    this._stockQuantity = stockQuantity;
  }

  publish(): void {
    this._isPublished = true;
  }

  unpublish(): void {
    this._isPublished = false;
  }

  static restore(
    id: string,
    name: string,
    description: string,
    category: string,
    price: number,
    isPublished: boolean,
    imageURLs: readonly string[],
    brand: string,
    stockQuantity: number,
    sellerId: string,
  ): Product {
    return new Product(
      id,
      name,
      description,
      category,
      price,
      isPublished,
      imageURLs,
      brand,
      stockQuantity,
      sellerId,
    );
  }

  static create({
    name,
    description,
    category,
    price,
    isPublished,
    imageURLs,
    brand,
    stockQuantity,
    sellerId,
  }: ProductProps) {
    const id = uuidv4();

    return new Product(
      id,
      name,
      description,
      category,
      price,
      isPublished,
      imageURLs,
      brand,
      stockQuantity,
      sellerId,
    );
  }

  purchase(sellerId: string, quantity: number): void {
    if (this.sellerId !== sellerId) {
      throw new ValidationError('Product does not belong to seller.');
    }

    if (!this._isPublished) {
      throw new ValidationError('Product is not published.');
    }

    this.decreaseQuantity(quantity);
  }

  private decreaseQuantity(quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new ValidationError('Quantity must be a positive integer.');
    }
    if (quantity > this._stockQuantity) {
      throw new ValidationError('Insufficient stock.');
    }
    this._stockQuantity -= quantity;
  }

  private static validatePrice(price: number): void {
    if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_MONEY_CENTS) {
      throw new ValidationError('Price must be positive integer cents within the supported range.');
    }
  }

  private static validateStockQuantity(stockQuantity: number): void {
    if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
      throw new ValidationError('Stock quantity must be a nonnegative safe integer.');
    }
  }
}
