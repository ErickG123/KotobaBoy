export async function compositeCanvasWithOverlay(
  canvas: HTMLCanvasElement,
  stage: HTMLDivElement,
  overlay: HTMLDivElement,
): Promise<HTMLCanvasElement> {
  const stageBounds = stage.getBoundingClientRect();
  const overlayBounds = overlay.getBoundingClientRect();
  const canvasBounds = canvas.getBoundingClientRect();
  if (
    stageBounds.width <= 0 ||
    stageBounds.height <= 0 ||
    overlayBounds.width <= 0 ||
    canvasBounds.width <= 0 ||
    canvasBounds.height <= 0 ||
    canvas.width <= 0 ||
    canvas.height <= 0
  ) {
    throw new Error('Não foi possível medir a legenda para compor a captura.');
  }

  const imageScale = Math.min(
    canvasBounds.width / canvas.width,
    canvasBounds.height / canvas.height,
  );
  const imageWidth = canvas.width * imageScale;
  const imageHeight = canvas.height * imageScale;
  const imageLeft = canvasBounds.left + (canvasBounds.width - imageWidth) / 2;
  const imageTop = canvasBounds.top + (canvasBounds.height - imageHeight) / 2;

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('xmlns', svgNamespace);
  svg.setAttribute('width', String(canvas.width));
  svg.setAttribute('height', String(canvas.height));
  svg.setAttribute(
    'viewBox',
    `${imageLeft - stageBounds.left} ${imageTop - stageBounds.top} ${imageWidth} ${imageHeight}`,
  );
  const foreignObject = document.createElementNS(svgNamespace, 'foreignObject');
  foreignObject.setAttribute('x', String(overlayBounds.left - stageBounds.left));
  foreignObject.setAttribute('y', String(overlayBounds.top - stageBounds.top));
  foreignObject.setAttribute('width', String(overlayBounds.width));
  foreignObject.setAttribute('height', String(overlayBounds.height));

  const clone = overlay.cloneNode(true) as HTMLDivElement;
  copyComputedStyles(overlay, clone);
  clone.querySelector('.overlay-drag-handle')?.remove();
  clone.style.position = 'static';
  clone.style.inset = 'auto';
  clone.style.transform = 'none';
  clone.style.width = `${overlayBounds.width}px`;
  clone.style.maxWidth = `${overlayBounds.width}px`;
  clone.style.height = 'auto';
  clone.style.maxHeight = 'none';
  clone.style.overflow = 'visible';
  clone.style.boxSizing = 'border-box';

  const xhtml = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
  xhtml.append(clone);
  foreignObject.append(xhtml);
  svg.append(foreignObject);

  const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const overlayBitmap = await createImageBitmap(svgBlob);
  const composite = document.createElement('canvas');
  composite.width = canvas.width;
  composite.height = canvas.height;
  const context = composite.getContext('2d');
  if (!context) {
    overlayBitmap.close();
    throw new Error('Não foi possível compor a captura PNG.');
  }
  try {
    context.drawImage(overlayBitmap, 0, 0, composite.width, composite.height);
    context.globalCompositeOperation = 'destination-over';
    context.drawImage(canvas, 0, 0);
    context.globalCompositeOperation = 'source-over';
  } finally {
    overlayBitmap.close();
  }
  return composite;
}

function copyComputedStyles(source: Element, target: HTMLElement): void {
  const styles = getComputedStyle(source);
  for (let index = 0; index < styles.length; index += 1) {
    const property = styles.item(index);
    target.style.setProperty(property, styles.getPropertyValue(property));
  }
  const sourceChildren = Array.from(source.children);
  const targetChildren = Array.from(target.children);
  for (let index = 0; index < sourceChildren.length; index += 1) {
    const targetChild = targetChildren[index];
    const sourceChild = sourceChildren[index];
    if (sourceChild && targetChild instanceof HTMLElement) {
      copyComputedStyles(sourceChild, targetChild);
    }
  }
}
