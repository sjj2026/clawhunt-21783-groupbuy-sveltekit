import { cloneSeedProducts } from '$lib/data/products.js';
import { createInventory } from '$lib/server/inventory.js';

let sharedStore = null;

export function resetStore() {
  const products = cloneSeedProducts();
  sharedStore = {
    products,
    inventory: createInventory(products),
    orders: new Map(),
    nextOrderSeq: 1
  };
  return sharedStore;
}

export function getStore() {
  if (sharedStore === null) {
    resetStore();
  }
  return sharedStore;
}
