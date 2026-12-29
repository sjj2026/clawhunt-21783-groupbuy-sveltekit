<script>
  import { formatYuan } from '$lib/format.js';
  let { data } = $props();
</script>

<h1>山野集 · 团购集单工作台</h1>
<p class="promo-note">全场满 {formatYuan(data.promo.thresholdFen)} 立减 {formatYuan(data.promo.offFen)}</p>

<ul class="catalog-list">
  {#each data.items as item (item.id)}
    <li class="product-card" data-id={item.id}>
      <span class="product-title">{item.title}</span>
      <span class="product-price">{formatYuan(item.priceFen)}</span>
      <span class="product-stock">{item.available}</span>
    </li>
  {/each}
</ul>

{#if data.items.length === 0}
  <p class="empty-state">当前暂无在售商品</p>
{/if}

<style>
  .catalog-list { display: grid; gap: 12px; padding: 0; list-style: none; }
  .product-card { display: flex; gap: 16px; padding: 12px 16px; border: 1px solid #dde5d8; border-radius: 8px; }
  .product-price { font-weight: 600; color: #2f6b3a; }
</style>
