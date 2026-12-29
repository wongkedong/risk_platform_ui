import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import FinanceTable from '../src/components/FinanceTable.vue';
import type { FinanceTableColumn } from '../src/components/FinanceTable.types';

interface HoldingRow extends Record<string, any> {
  id: number;
}

function createHoldings(count: number, columnCount = 20): HoldingRow[] {
  const rows: HoldingRow[] = new Array(count);
  for (let r = 0; r < count; r += 1) {
    const row: HoldingRow = { id: r + 1 };
    for (let c = 0; c < columnCount; c += 1) {
      row[`c${c}`] = c === 0 ? `HOLD-${r + 1}` : r * columnCount + c;
    }
    rows[r] = row;
  }
  return rows;
}

function createColumns(columnCount = 20): FinanceTableColumn<HoldingRow>[] {
  return Array.from({ length: columnCount }, (_, index) => ({
    key: `c${index}`,
    title: `列${index}`,
    width: 120,
    fixed: index === 0 ? 'left' : index === columnCount - 1 ? 'right' : undefined,
    align: index === 0 ? 'left' : 'right',
    sortable: index < 2,
  }));
}

describe('FinanceTable (T2-3-02)', () => {
  it('virtualizes 10,000 rows x 20 columns with <= 60 DOM rows and render < 800ms', async () => {
    const columns = createColumns(20);
    const data = createHoldings(10000, 20);

    const start = performance.now();
    const wrapper = mount(FinanceTable, {
      props: {
        columns,
        data,
        height: 480,
        rowHeight: 36,
        tableId: 'holdings-table',
      },
    });
    await nextTick();
    const elapsed = performance.now() - start;

    const renderedRows = wrapper.findAll('.fin-table__row');
    expect(renderedRows.length).toBeGreaterThan(0);
    expect(renderedRows.length).toBeLessThanOrEqual(60);
    expect(renderedRows.length).toBeLessThan(10000);
    expect(elapsed).toBeLessThan(800);
    expect(wrapper.find('[data-table-id="holdings-table"]').exists()).toBe(true);
    expect(wrapper.findAll('.fin-table__cell--header')).toHaveLength(20);
    expect(wrapper.find('.fin-table__row').text()).toContain('HOLD-1');

    wrapper.unmount();
  });

  it('pins left/right fixed columns with sticky offsets', () => {
    const columns = createColumns(4);
    const data = createHoldings(5, 4);
    const wrapper = mount(FinanceTable, {
      props: { columns, data, height: 240, rowHeight: 36 },
    });

    const firstHeader = wrapper.find('[data-column-key="c0"]');
    const lastHeader = wrapper.find('[data-column-key="c3"]');
    expect(firstHeader.attributes('style')).toContain('position: sticky');
    expect(firstHeader.attributes('style')).toContain('left: 0px');
    expect(lastHeader.attributes('style')).toContain('right: 0px');

    wrapper.unmount();
  });

  it('renders summary footer row', () => {
    const columns: FinanceTableColumn<HoldingRow>[] = [
      { key: 'id', title: '序号', width: 100 },
      { key: 'amount', title: '金额', width: 140, summary: 'sum' },
      { key: 'count', title: '笔数', width: 100, summary: 'count' },
    ];
    const data = [
      { id: 1, amount: 100.5, count: 1 },
      { id: 2, amount: 200.5, count: 1 },
    ];
    const wrapper = mount(FinanceTable, {
      props: {
        columns,
        data,
        height: 200,
        summaryLabel: '合计',
        summary: (rows) => ({ id: `${rows.length} 行` }),
      },
    });

    const footer = wrapper.find('.fin-table__footer');
    expect(footer.exists()).toBe(true);
    expect(footer.text()).toContain('2 行');
    expect(footer.text()).toContain('301');
    expect(footer.text()).toContain('2');
    wrapper.unmount();
  });

  it('supports header sorting, preference persistence hooks and column visibility', async () => {
    const preferenceSaver = vi.fn();
    const preferenceLoader = vi.fn(async () => ({ sorting: [] }));
    const columns: FinanceTableColumn<HoldingRow>[] = [
      { key: 'id', title: 'ID', width: 100, sortable: true },
      { key: 'amount', title: '金额', width: 120, sortable: true },
    ];
    const data = [
      { id: 1, amount: 30 },
      { id: 2, amount: 10 },
      { id: 3, amount: 20 },
    ];
    const wrapper = mount(FinanceTable, {
      props: {
        columns,
        data,
        height: 240,
        tableId: 'pref-table',
        preferenceLoader,
        preferenceSaver,
      },
    });
    await nextTick();
    await Promise.resolve();
    await nextTick();
    expect(preferenceLoader).toHaveBeenCalledTimes(1);

    const amountHeader = wrapper.find('[data-column-key="amount"].fin-table__cell--header');
    await amountHeader.trigger('click');
    await nextTick();
    expect(wrapper.emitted('sort-change')?.[0]).toEqual([[{ id: 'amount', desc: false }]]);
    expect(preferenceSaver).toHaveBeenCalledTimes(1);
    expect(preferenceSaver.mock.calls[0][0]).toMatchObject({
      sorting: [{ id: 'amount', desc: false }],
    });
    expect(wrapper.findAll('.fin-table__row')[0].text()).toContain('10');

    await amountHeader.trigger('click');
    await nextTick();
    expect(wrapper.emitted('sort-change')?.[1]).toEqual([[{ id: 'amount', desc: true }]]);
    expect(wrapper.findAll('.fin-table__row')[0].text()).toContain('30');

    (wrapper.vm as unknown as { toggleColumn: (key: string, visible?: boolean) => void }).toggleColumn(
      'amount',
      false,
    );
    await nextTick();
    expect(wrapper.findAll('.fin-table__cell--header')).toHaveLength(1);
    expect(wrapper.emitted('update:columnVisibility')?.at(-1)).toEqual([{ amount: false }]);

    wrapper.unmount();
  });

  it('applies persisted sorting from preferenceLoader on mount', async () => {
    const columns: FinanceTableColumn<HoldingRow>[] = [
      { key: 'id', title: 'ID', width: 100, sortable: true },
      { key: 'amount', title: '金额', width: 120, sortable: true },
    ];
    const data = [
      { id: 1, amount: 30 },
      { id: 2, amount: 10 },
      { id: 3, amount: 20 },
    ];
    const wrapper = mount(FinanceTable, {
      props: {
        columns,
        data,
        height: 240,
        preferenceLoader: async () => ({ sorting: [{ id: 'amount', desc: true }] }),
      },
    });
    await nextTick();
    await Promise.resolve();
    await nextTick();
    expect(wrapper.findAll('.fin-table__row')[0].text()).toContain('30');
    wrapper.unmount();
  });
});
