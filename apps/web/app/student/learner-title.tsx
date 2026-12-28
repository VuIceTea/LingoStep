import './learner-title.css';

export type LearnerTitle = {
  tier: number;
  name: string;
  next: { name: string; level: number } | null;
};

export function TitleBadge({ title, level }: { title: Pick<LearnerTitle, 'tier' | 'name'>; level?: number }) {
  return (
    <span className="title39" data-tier={title.tier}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path fill="currentColor" d="M2 5l6 5 4-8 4 8 6-5-2 12H4zM5 19h14v2H5z" />
      </svg>
      {title.name}{level ? ' · Cấp ' + level : ''}
    </span>
  );
}
