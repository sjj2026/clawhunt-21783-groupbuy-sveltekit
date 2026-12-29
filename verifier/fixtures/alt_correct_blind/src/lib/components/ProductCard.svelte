<script>
  let { item, formatYuan } = $props();
</script>

<li class="product-card" data-id={item.id}>
  <span class="product-title">{item.title}</span>
  <span class="product-price">{formatYuan(item.priceFen)}</span>
  <span class="product-stock">{item.available}</span>
</li>
