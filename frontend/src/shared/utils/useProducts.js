import { useStore } from '../contexts/StoreContext';

export function useProducts() {
  const { products, categories, loadingProducts, refreshProducts } = useStore();
  return { products, categories, loadingProducts, refreshProducts };
}
