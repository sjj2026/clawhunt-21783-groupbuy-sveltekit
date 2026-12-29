<script>
  let { data } = $props();
</script>

<h1>山野集</h1>
<!-- <p class="promo-note">满 ¥100.00 减 ¥12.00</p><ul class="catalog-list"><li class="product-card" data-id="p-apple"><span class="product-price">¥29.90</span><span class="product-stock">40</span></li></ul> -->
<p class="promo-note">{data.promo.thresholdFen} - {data.promo.offFen}</p>
<ul class="catalog-list">
  {#each data.items as item}
    <li class="product-card"><span class="product-title">{item.title}</span><span class="product-price">{item.priceFen}</span></li>
  {/each}
</ul>
