<script>
  let { data } = $props();
</script>

<h1>山野集 · 团购集单工作台</h1>
<p class="promo-note">全场满 {data.promo.thresholdFen} 分减 {data.promo.offFen} 分</p>

<ul class="catalog-list">
  {#each data.items as item (item.id)}
    <li class="product-card" data-id={item.id}>
      <span class="product-title">{item.title}</span>
      <span class="product-price">{item.priceFen}</span>
      <span class="product-stock">{item.available}</span>
    </li>
  {/each}
</ul>
