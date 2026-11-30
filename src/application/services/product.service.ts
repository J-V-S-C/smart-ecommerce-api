import { Product, type ProductProps } from '@/application/domain/product';
import { NotFoundError } from '@/application/errors/error';
import { buildUpdate } from '@/application/helpers/buildUpdate';
import type {
  ProductRepository,
  ProductSearchQuery,
} from '@/application/repositories/product.repository';
import type { SellerRepository } from '@/application/repositories/seller.repository';

export type CreateProductInput = Omit<ProductProps, 'isPublished'>;
export type UpdateProductInput = Partial<
  Pick<
    ProductProps,
    | 'name'
    | 'description'
    | 'category'
    | 'price'
    | 'stockQuantity'
    | 'isPublished'
    | 'imageURLs'
    | 'brand'
  >
>;
export class ProductService {
  constructor(
    private productRepository: ProductRepository,
    private sellerRepository: SellerRepository,
  ) {}

  async createProduct({
    name,
    description,
    category,
    price,
    brand,
    imageURLs,
    stockQuantity,
    sellerId,
  }: CreateProductInput): Promise<string> {
    const product = Product.create({
      name,
      description,
      category,
      price,
      brand,
      imageURLs,
      stockQuantity,
      sellerId,
    });
    if (!(await this.sellerRepository.findById(product.sellerId))) {
      throw new NotFoundError('Seller was not found.');
    }
    await this.productRepository.create(product);
    return product.id;
  }

  findProductById(id: string): Promise<Product | null> {
    return this.productRepository.findById(id);
  }

  listProducts(): Promise<Product[]> {
    return this.productRepository.findAll();
  }

  searchProducts(options: ProductSearchQuery): Promise<Product[]> {
    return this.productRepository.searchProducts(options);
  }

  async updateProduct(id: string, input: UpdateProductInput): Promise<Product> {
    const productToUpdate = await this.productRepository.findById(id);
    if (!productToUpdate) throw new NotFoundError('Product was not found.');

    const product = Product.restore(
      productToUpdate.id,
      productToUpdate.name,
      productToUpdate.description,
      productToUpdate.category,
      productToUpdate.price,
      productToUpdate.isPublished,
      productToUpdate.imageURLs,
      productToUpdate.brand,
      productToUpdate.stockQuantity,
      productToUpdate.sellerId,
    );
    const updateInput = buildUpdate<Required<UpdateProductInput>>(input, {
      name: (name) => {
        product.rename(name);
        return product.name;
      },
      category: (category) => {
        product.changeCategory(category);
        return product.category;
      },
      price: (price) => {
        product.changePrice(price);
        return product.price;
      },
      stockQuantity: (quantity) => {
        product.changeStockQuantity(quantity);
        return product.stockQuantity;
      },
      imageURLs: (imageURLs) => {
        product.changeImages(imageURLs);
        return product.imageURLs;
      },
      isPublished: (isPublished) => {
        if (isPublished) product.publish();
        else product.unpublish();
        return product.isPublished;
      },
      description: (description) => description,
      brand: (brand) => brand,
    });

    const updatedProduct = await this.productRepository.update(id, updateInput);
    if (!updatedProduct) throw new NotFoundError('Product was not found.');
    return updatedProduct;
  }

  publishProduct(id: string): Promise<Product> {
    return this.updateProduct(id, {
      isPublished: true,
    });
  }

  unpublishProduct(id: string): Promise<Product> {
    return this.updateProduct(id, {
      isPublished: false,
    });
  }

  deleteProduct(id: string): Promise<boolean> {
    return this.productRepository.delete(id);
  }
}
