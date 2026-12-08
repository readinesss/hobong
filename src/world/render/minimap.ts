const palette = ['#71bed5', '#3c6e50', '#d5be8c', '#a4c885'] as const;

function layer(tile: string) {
  return tile === '~' ? 0 : tile === '#' ? 1 : tile === '=' || tile === '+' ? 2 : 3;
}

/** Batch contiguous, same-color tiles into four static SVG paths. */
export function miniMapPaths(map: readonly string[]) {
  const paths = ['', '', '', ''];
  for (const [y, row] of map.entries()) {
    let x = 0;
    while (x < row.length) {
      const index = layer(row[x]!);
      let end = x + 1;
      while (end < row.length && layer(row[end]!) === index) end += 1;
      const width = end - x;
      paths[index] += `M${x} ${y}h${width}v1h-${width}z`;
      x = end;
    }
  }
  return palette.map((fill, index) => ({ fill, d: paths[index]! }));
}
