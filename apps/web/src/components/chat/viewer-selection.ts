export function reconcileViewerSelection(
  current: { id: string; index: number },
  images: { id?: string }[],
) {
  const index = images.findIndex((image) => image.id === current.id);
  if (index >= 0) return index === current.index ? current : { ...current, index };
  const nearestIndex = Math.min(current.index, images.length - 1);
  const id = images[nearestIndex]?.id;
  return id ? { id, index: nearestIndex } : null;
}
