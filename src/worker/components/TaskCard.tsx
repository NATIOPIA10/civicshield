import { Link } from "react-router-dom";
import { CATEGORY_ICON, Icon } from "../../components/icons";
import type { WorkerAssignedTask } from "../types/worker";
import { WORKER_CATEGORY_META } from "../types/worker";
import { isTaskOverdue } from "../utils/storage";
import { TaskPriorityBadge, TaskStatusBadge } from "./StatusBadge";

interface TaskCardProps {
  task: WorkerAssignedTask;
  onStartTask?: (taskId: string) => void;
  compact?: boolean;
}

export function TaskCard({ task, onStartTask, compact = false }: TaskCardProps) {
  const overdue = isTaskOverdue(task.dueDate, task.status);
  const doneChecklist = task.checklist.filter((c) => c.done).length;

  return (
    <article className="card flex flex-col justify-between rounded-2xl p-5 transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic"
            >
              <Icon name={CATEGORY_ICON[task.category]} className="h-4 w-4" />
            </span>
            <div>
              <p className="font-mono text-xs font-semibold text-muted">
                {task.id} · {task.reportRef}
              </p>
              <p className="text-xs text-muted">{WORKER_CATEGORY_META[task.category].label}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {overdue && <span className="pill bg-alert-soft text-alert">Overdue</span>}
            <TaskPriorityBadge priority={task.priority} />
            <TaskStatusBadge status={task.status} />
          </div>
        </div>

        <h3 className="mt-3 text-base font-bold leading-snug text-ink">
          <Link to={`/staff/worker/tasks/${task.id}`} className="hover:text-civic hover:underline">
            {task.title}
          </Link>
        </h3>

        {!compact && (
          <p className="mt-1.5 line-clamp-2 text-sm text-muted">{task.description}</p>
        )}

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-muted">Progress</span>
            <span>{task.progressPercent}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-paper">
            <div
              className={`h-full rounded-full transition-all ${
                task.status === "completed"
                  ? "bg-civic"
                  : overdue
                    ? "bg-alert"
                    : "bg-civic-mid"
              }`}
              style={{ width: `${task.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
            {task.area}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" className="h-3.5 w-3.5" />
            Due {new Date(task.dueDate).toLocaleDateString()}
          </span>
          {task.checklist.length > 0 && (
            <span>
              Checklist {doneChecklist}/{task.checklist.length}
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link to={`/staff/worker/tasks/${task.id}`} className="btn btn-secondary btn-sm flex-1">
            View details
          </Link>
          {task.status === "pending" && onStartTask && (
            <button
              type="button"
              onClick={() => onStartTask(task.id)}
              className="btn btn-primary btn-sm flex-1"
            >
              Start work
            </button>
          )}
          {(task.status === "in_progress" || task.status === "on_hold") && (
            <Link
              to={`/staff/worker/submit-report/${task.id}`}
              className="btn btn-primary btn-sm flex-1"
            >
              Submit report
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
