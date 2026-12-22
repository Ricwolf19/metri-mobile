import { Text, View } from 'react-native';

import type { TableCell } from './markdown-blocks';

type OpenLink = (href: string) => void;

/**
 * A cell's text; a linked one is tappable and looks like every other link in
 * the docs (lime, underlined) — the food tables say "tap a food", and the
 * flattened text used to swallow the link.
 */
const CellText = ({
  cell,
  className,
  onLinkPress,
}: {
  cell: TableCell;
  className: string;
  onLinkPress: OpenLink;
}) => {
  const { href } = cell;
  return (
    <Text
      onPress={href ? () => onLinkPress(href) : undefined}
      accessibilityRole={href ? 'link' : undefined}
      className={[className, href ? 'text-accent underline' : ''].join(' ')}
    >
      {cell.text}
    </Text>
  );
};

/** Up to this many columns a phone-width grid still reads; wider tables stack. */
const GRID_MAX_COLUMNS = 4;

const EMPTY: TableCell = { text: '', href: null };

/**
 * A markdown table as a compact grid: one header line, one row per line, the
 * first column a little wider and bold. Cells wrap rather than scroll, so the
 * grid never overflows the screen. A row per card (the previous layout) spent
 * a whole card on three numbers and read like a form.
 */
const GridTable = ({
  headers,
  rows,
  onLinkPress,
}: {
  headers: string[];
  rows: TableCell[][];
  onLinkPress: OpenLink;
}) => (
  <View className="mb-3 overflow-hidden rounded-card border border-ink-700">
    <View className="flex-row border-b border-ink-700 bg-ink-850 px-3 py-2">
      {headers.map((h, c) => (
        <Text
          key={c}
          className={[
            'font-mono-medium text-xs uppercase tracking-wider text-ink-300',
            c === 0 ? 'flex-[1.3]' : 'flex-1 pl-2',
          ].join(' ')}
        >
          {h}
        </Text>
      ))}
    </View>
    {rows.map((cells, r) => (
      <View
        key={r}
        className={[
          'flex-row px-3 py-2',
          r < rows.length - 1 ? 'border-b border-ink-800' : '',
        ].join(' ')}
      >
        {headers.map((_, c) => (
          <CellText
            key={c}
            cell={cells[c] ?? EMPTY}
            onLinkPress={onLinkPress}
            className={[
              'text-sm leading-5',
              c === 0 ? 'flex-[1.3] font-sans-semibold text-ink-50' : 'flex-1 pl-2 text-ink-200',
            ].join(' ')}
          />
        ))}
      </View>
    ))}
  </View>
);

/** A wide table (more columns than a grid can hold): one card per row, labelled lines. */
const StackedTable = ({
  headers,
  rows,
  onLinkPress,
}: {
  headers: string[];
  rows: TableCell[][];
  onLinkPress: OpenLink;
}) => (
  <View className="mb-3 gap-2">
    {rows.map((cells, r) => (
      <View key={r} className="rounded-card border border-ink-700 bg-ink-850 p-3">
        {cells.map((cell, c) =>
          !cell.text ? null : c === 0 ? (
            <CellText
              key={c}
              cell={cell}
              onLinkPress={onLinkPress}
              className="text-[15px] font-sans-semibold text-ink-50"
            />
          ) : (
            <View key={c} className="mt-1.5 flex-row items-baseline gap-2">
              {headers[c] ? (
                <Text className="w-20 font-mono-medium text-xs uppercase tracking-wider text-ink-300">
                  {headers[c]}
                </Text>
              ) : null}
              <CellText
                cell={cell}
                onLinkPress={onLinkPress}
                className="flex-1 text-sm leading-5 text-ink-200"
              />
            </View>
          ),
        )}
      </View>
    ))}
  </View>
);

/**
 * A markdown table, drawn by the app rather than the native renderer: a grid
 * up to four columns, a card per row past that, cells that wrap — never a
 * block that scrolls sideways (`markdown-blocks.ts` says why). A linked cell
 * opens through the same handler as the links in the prose around it.
 */
export const MarkdownTable = ({
  headers,
  rows,
  onLinkPress,
}: {
  headers: string[];
  rows: TableCell[][];
  onLinkPress: OpenLink;
}) =>
  headers.length <= GRID_MAX_COLUMNS ? (
    <GridTable headers={headers} rows={rows} onLinkPress={onLinkPress} />
  ) : (
    <StackedTable headers={headers} rows={rows} onLinkPress={onLinkPress} />
  );
