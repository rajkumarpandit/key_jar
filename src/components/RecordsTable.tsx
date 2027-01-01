import { LayoutList, Pencil, Table2, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

export type ListView = 'cards' | 'table';

export interface Column<T> {
  header: string;
  render: (item: T) => ReactNode;
}

export function ViewToggle({
  view,
  onChange,
}: {
  view: ListView;
  onChange: (view: ListView) => void;
}) {
  const options = [
    { id: 'cards' as const, label: 'Cards', icon: LayoutList },
    { id: 'table' as const, label: 'Table', icon: Table2 },
  ];

  return (
    <div className="flex justify-end">
      <div
        role="group"
        aria-label="View"
        className="flex gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1"
      >
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => onChange(id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              view === id ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface RecordsTableProps<T> {
  items: T[];
  /** The first column stays in place while the others scroll sideways. */
  columns: Column<T>[];
  nameOf: (item: T) => string;
  onEdit: (item: T) => void;
  onDelete: (item: T) => void;
}

export function RecordsTable<T extends { id: string }>({
  items,
  columns,
  nameOf,
  onEdit,
  onDelete,
}: RecordsTableProps<T>) {
  return (
    // `relative` keeps the screen-reader-only header inside the scroll box.
    <div className="relative overflow-x-auto rounded-2xl border border-slate-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
          <tr>
            {columns.map((column, index) => (
              <th
                key={column.header}
                scope="col"
                className={`whitespace-nowrap px-2 py-2.5 font-medium ${
                  index === 0 ? 'sticky left-0 z-10 bg-slate-900' : ''
                }`}
              >
                {column.header}
              </th>
            ))}
            <th scope="col" className="px-3 py-2.5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {items.map((item) => (
            <tr key={item.id}>
              {columns.map((column, index) => (
                <td
                  key={column.header}
                  className={`px-2 py-2 align-middle ${
                    index === 0
                      ? 'sticky left-0 z-10 max-w-24 break-words bg-slate-950 font-medium text-slate-100'
                      : 'text-slate-300'
                  }`}
                >
                  {column.render(item)}
                </td>
              ))}
              <td className="px-2 py-2">
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label={`Edit ${nameOf(item)}`}
                    className="flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    aria-label={`Delete ${nameOf(item)}`}
                    className="flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
