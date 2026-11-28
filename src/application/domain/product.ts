import { v4 as uuidv4 } from 'uuid';

export type ProductProps = {
  name: string;
  description: string;
  category: string;
  price: number;
  stockQuantity?: number;
  isPublished?: boolean;
  imageURLs?: string[];
  brand?: string;
};
export class Product {
  constructor(
    public readonly id: string,
    public name: string,
    public description: string,
    public category: string,
    public price: number,
    public isPublished: boolean = false,
    public imageURLs: string[] = [],
    public brand: string = '',
    public stockQuantity: number = 0,
  ) {}

  static create({
    name,
    description,
    category,
    price,
    isPublished,
    imageURLs,
    brand,
    stockQuantity,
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
    );
  }

  decreaseQuantity(quantity: number) {
    this.stockQuantity -= quantity;
  }
}
