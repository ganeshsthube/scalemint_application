import { useState } from 'react';
import type { ChecklistItem } from '../types/checklist';
import { ChecklistStepDetailPage } from '../pages/ChecklistStepDetailPage';

interface ChecklistFlowProps {
  items: ChecklistItem[];
  workspaceId: string;
}

const partyLabel: Record<ChecklistItem['responsibleParty'], string> = {
  ADMIN: 'ScaleMint admin',
  EMPLOYEE: 'Assigned team',
  CLIENT: 'Client',
};

export function ChecklistFlow({ items, workspaceId }: ChecklistFlowProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const currentIndex = items.findIndex((item) => item.status === 'PENDING');

  return (
    <>
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <ol className="divide-y divide-slate-100">
          {items.map((item, index) => {
            const isDone = item.status === 'DONE';
            const isNotApplicable = item.status === 'NOT_APPLICABLE';
            const isComplete = isDone || isNotApplicable;
            const isNext = !isComplete && index === currentIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50"
                  aria-label={`Open checklist step ${index + 1}: ${item.itemName}`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${isDone ? 'border-emerald-600 bg-emerald-600 text-white' : isNotApplicable ? 'border-slate-300 bg-slate-100 text-slate-500' : isNext ? 'border-emerald-600 bg-white text-emerald-700' : 'border-slate-300 bg-white text-slate-500'}`}>
                    {isDone ? '✓' : isNotApplicable ? '–' : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-medium text-slate-900 group-hover:text-emerald-800">{item.itemName}</span>
                      <span className={`text-xs ${isDone ? 'text-emerald-700' : isNext ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {isDone ? 'Complete' : isNotApplicable ? 'Not needed' : isNext ? 'Next' : 'Upcoming'}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">
                      {isNotApplicable
                        ? 'Not needed for this client’s decision'
                        : isDone && item.completedAt
                        ? `Completed ${new Date(item.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : partyLabel[item.responsibleParty]}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-slate-400 group-hover:text-emerald-700">View <span aria-hidden="true">→</span></span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {selectedItemId && <ChecklistStepDetailPage workspaceId={workspaceId} itemId={selectedItemId} onClose={() => setSelectedItemId(null)} />}
    </>
  );
}
