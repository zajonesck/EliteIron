'use client';

import { useState, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ShoppingBag, Check } from 'lucide-react';
import type { PrintfulProductDetailFull } from '@/lib/printful';
import { getProductImageOverride } from '@/lib/productImageOverrides';
import { useCart } from '@/lib/cart';

interface Props {
  product: PrintfulProductDetailFull;
}

export default function ProductDetail({ product }: Props) {
  const { sync_product, sync_variants } = product;
  const { addItem, openCart } = useCart();
  const [added, setAdded] = useState(false);

  const synced = useMemo(() => sync_variants.filter(v => v.synced), [sync_variants]);
  const variants = useMemo(() => synced.filter(v => v.availability_status === 'active'), [synced]);
  const soldOut = variants.length === 0;

  const sizes = useMemo(() => [...new Set(variants.map(v => v.size))], [variants]);
  const colors = useMemo(() => [...new Set(variants.map(v => v.color))], [variants]);
  // Printful's color for a one-color product is often just the blank fabric, so don't show it
  const hasColors = useMemo(() => new Set(synced.map(v => v.color)).size > 1, [synced]);

  const [selectedSize, setSelectedSize] = useState(variants[0]?.size ?? '');
  const [selectedColor, setSelectedColor] = useState(variants[0]?.color ?? '');

  const selectedVariant = useMemo(
    () => variants.find(v => v.size === selectedSize && v.color === selectedColor) ?? null,
    [variants, selectedSize, selectedColor]
  );

  const availableSizesForColor = useMemo(
    () => new Set(variants.filter(v => v.color === selectedColor).map(v => v.size)),
    [variants, selectedColor]
  );

  // Preview image: use the selected variant's (or color's) preview file, or fall back to product thumbnail
  const previewImage = useMemo(() => {
    const override = getProductImageOverride(sync_product.name);
    if (override) return override;
    const shown = selectedVariant ?? variants.find(v => v.color === selectedColor);
    const preview = shown?.files?.find(f => f.type === 'preview');
    return preview?.preview_url ?? sync_product.thumbnail_url;
  }, [selectedVariant, variants, selectedColor, sync_product]);

  function handleAddToCart() {
    if (!selectedVariant) return;
    addItem({
      variantId: selectedVariant.id,
      productId: sync_product.id,
      name: `${sync_product.name} — ${selectedVariant.size}${hasColors ? ` / ${selectedVariant.color}` : ''}`,
      price: parseFloat(selectedVariant.retail_price),
      thumbnail: previewImage,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  }

  return (
    <main className="bg-black min-h-screen pt-28 pb-20">
      <div className="max-w-6xl mx-auto px-6">
        <Link
          href="/store"
          className="inline-flex items-center gap-2 text-gray-500 hover:text-white text-xs uppercase tracking-widest font-bold mb-10 transition-colors"
        >
          <ArrowLeft size={14} />
          Back to Store
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Image */}
          <div className="relative aspect-square bg-zinc-900">
            <Image
              src={previewImage}
              alt={sync_product.name}
              fill
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
              priority
            />
          </div>

          {/* Info */}
          <div className="flex flex-col">
            <p className="text-[#C41E1E] text-xs font-bold tracking-[0.3em] uppercase mb-3">
              Elite Iron Merch
            </p>
            <h1 className="text-white font-black text-3xl md:text-4xl uppercase leading-tight mb-2">
              {sync_product.name}
            </h1>
            <div className="text-[#C41E1E] font-black text-2xl mb-6">
              {selectedVariant
                ? `$${parseFloat(selectedVariant.retail_price).toFixed(2)}`
                : `From $${Math.min(...synced.map(v => parseFloat(v.retail_price))).toFixed(2)}`}
            </div>

            <div className="w-12 h-px bg-[#C41E1E] mb-8" />

            {/* Color selector */}
            {hasColors && !soldOut && (
              <div className="mb-6">
                <p className="text-gray-400 text-xs uppercase tracking-widest font-bold mb-3">
                  Color: <span className="text-white">{selectedColor}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {colors.map(color => (
                    <button
                      key={color}
                      onClick={() => {
                        setSelectedColor(color);
                        // If the current size isn't available in this color, make the buyer choose again
                        if (!variants.some(v => v.color === color && v.size === selectedSize)) {
                          setSelectedSize('');
                        }
                      }}
                      className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors ${
                        selectedColor === color
                          ? 'bg-[#C41E1E] border-[#C41E1E] text-white'
                          : 'border-white/20 text-gray-300 hover:border-white/50 hover:text-white'
                      }`}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Size selector */}
            {sizes.length > 0 && (
              <div className="mb-8">
                <p className="text-gray-400 text-xs uppercase tracking-widest font-bold mb-3">
                  Size: <span className="text-white">{selectedSize || 'Choose a size'}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {sizes.map(size => {
                    const available = availableSizesForColor.has(size);
                    return (
                      <button
                        key={size}
                        onClick={() => available && setSelectedSize(size)}
                        disabled={!available}
                        className={`min-w-14 px-3 py-2 text-xs font-bold uppercase tracking-wider border transition-colors ${
                          selectedSize === size
                            ? 'bg-[#C41E1E] border-[#C41E1E] text-white'
                            : available
                            ? 'border-white/20 text-gray-300 hover:border-white/50 hover:text-white'
                            : 'border-white/5 text-gray-700 cursor-not-allowed line-through'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              onClick={handleAddToCart}
              disabled={!selectedVariant}
              className={`flex items-center justify-center gap-2 w-full py-4 font-black text-sm tracking-[0.15em] uppercase transition-all duration-200 ${
                added
                  ? 'bg-green-700 text-white'
                  : selectedVariant
                  ? 'bg-[#C41E1E] hover:bg-[#E02020] text-white'
                  : 'bg-zinc-800 text-gray-600 cursor-not-allowed'
              }`}
            >
              {added ? (
                <>
                  <Check size={16} />
                  Added to Cart
                </>
              ) : (
                <>
                  <ShoppingBag size={16} />
                  {soldOut ? 'Sold Out' : 'Add to Cart'}
                </>
              )}
            </button>

            <p className="text-gray-600 text-xs text-center mt-4">
              Fulfilled by Printful · Ships worldwide
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
