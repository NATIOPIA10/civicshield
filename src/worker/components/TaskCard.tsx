import { Link } from "react-router-dom";
import { CATEGORY_ICON, Icon } from "../../components/icons";
<<<<<<< HEAD
=======
import { directionsLink, mapLink } from "../../mapLinks";
>>>>>>> main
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
<<<<<<< HEAD
  const doneChecklist = task.checklist.filter((c) => c.done).length;
=======
  const doneChecklist = task.checklist.filter((item) => item.done).length;
>>>>>>> main

  return (
    <article className="card flex flex-col justify-between rounded-2xl p-5 transition-shadow hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
<<<<<<< HEAD
            <span
              aria-hidden
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic"
            >
=======
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-civic-soft text-civic">
>>>>>>> main
              <Icon name={CATEGORY_ICON[task.category]} className="h-4 w-4" />
            </span>
            <div>
              <p className="font-mono text-xs font-semibold text-muted">
<<<<<<< HEAD
                {task.id} · {task.reportRef}
=======
                {task.id}{task.reportRef ? ` · ${task.reportRef}` : ""}
>>>>>>> main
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

<<<<<<< HEAD
        {!compact && (
=======
        {!compact && task.description && (
>>>>>>> main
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
<<<<<<< HEAD
                task.status === "completed"
                  ? "bg-civic"
                  : overdue
                    ? "bg-alert"
                    : "bg-civic-mid"
=======
                task.status === "completed" ? "bg-civic" : overdue ? "bg-alert" : "bg-civic-mid"
>>>>>>> main
              }`}
              style={{ width: `${task.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
<<<<<<< HEAD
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

=======
          <span className="inline-flex items-center gap-1 font-medium text-ink">
            <Icon name="pin" className="h-3.5 w-3.5 text-civic" />
            {task.area}
          </span>
          {task.shift && (
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" className="h-3.5 w-3.5 text-civic" />
              {task.shift}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Icon name="clock" className="h-3.5 w-3.5" />
            {task.dueDate ? `Due ${new Date(task.dueDate).toLocaleDateString()}` : "No due date"}
          </span>
          {task.checklist.length > 0 && (
            <span>Checklist {doneChecklist}/{task.checklist.length}</span>
          )}
        </div>

        {task.lat !== undefined && task.lng !== undefined && (
          <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-xl bg-paper px-3 py-2 text-xs">
            <span className="font-mono text-muted">
              {task.lat.toFixed(4)}, {task.lng.toFixed(4)}
            </span>
            <a
              href={mapLink(task.lat, task.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="link ml-auto font-semibold"
            >
              Open map
            </a>
            <a
              href={directionsLink(task.lat, task.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="link font-semibold"
            >
              Directions
            </a>
          </div>
        )}

>>>>>>> main
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link to={`/staff/worker/tasks/${task.id}`} className="btn btn-secondary btn-sm flex-1">
            View details
          </Link>
          {task.status === "pending" && onStartTask && (
<<<<<<< HEAD
            <button
              type="button"
              onClick={() => onStartTask(task.id)}
              className="btn btn-primary btn-sm flex-1"
            >
=======
            <button type="button" onClick={() => onStartTask(task.id)} className="btn btn-primary btn-sm flex-1">
>>>>>>> main
              Start work
            </button>
          )}
          {(task.status === "in_progress" || task.status === "on_hold") && (
<<<<<<< HEAD
            <Link
              to={`/staff/worker/submit-report/${task.id}`}
              className="btn btn-primary btn-sm flex-1"
            >
=======
            <Link to={`/staff/worker/submit-report/${task.id}`} className="btn btn-primary btn-sm flex-1">
>>>>>>> main
              Submit report
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
