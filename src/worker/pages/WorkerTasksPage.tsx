import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import SpotMap from "../../components/SpotMap";
import { Alert, PageHeader } from "../../components/ui";
import { directionsLink, mapLink } from "../../mapLinks";
import { TaskCard } from "../components/TaskCard";
import { useWorkerData } from "../context/WorkerDataContext";
import type { WorkerAssignedTask } from "../types/worker";
import { isTaskOverdue } from "../utils/storage";

type TaskFilter = "all" | "pending" | "in_progress" | "completed" | "overdue";
type ViewMode = "list" | "by_location" | "map";

const FILTERS: { id: TaskFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "in_progress", label: "In progress" },
  { id: "completed", label: "Completed" },
  { id: "overdue", label: "Overdue" },
];

export function WorkerTasksPage() {
  const { loading, tasks, updateTaskProgress } = useWorkerData();
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [locationFilter, setLocationFilter] = useState("all");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [error, setError] = useState("");

  const locations = useMemo(() => {
    const unique = new Set<string>();
    tasks.forEach((t) => {
      if (t.area?.trim()) unique.add(t.area.trim());
    });
    return Array.from(unique).sort();
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (filter === "overdue") {
        if (!isTaskOverdue(task.dueDate, task.status)) return false;
      } else if (filter !== "all" && task.status !== filter) {
        return false;
      }
      if (locationFilter !== "all" && task.area !== locationFilter) return false;
      return true;
    });
  }, [tasks, filter, locationFilter]);

  const groupedByLocation = useMemo(() => {
    const groups = new Map<string, WorkerAssignedTask[]>();
    for (const t of visibleTasks) {
      const key = t.area || "Unassigned location";
      const list = groups.get(key) ?? [];
      list.push(t);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [visibleTasks]);

  const tasksWithCoords = useMemo(
    () => visibleTasks.filter((t) => t.lat !== undefined && t.lng !== undefined),
    [visibleTasks]
  );

  const startTask = async (taskId: string) => {
    setError("");
    const result = await updateTaskProgress({
      taskId,
      status: "in_progress",
      progressPercent: 35,
      note: "Started work.",
    });
    if (!result.ok) setError(result.error ?? "Could not start task.");
  };

  if (loading) return <p className="text-muted">Loading tasks...</p>;

  return (
    <div>
      <PageHeader
        title="Assigned Tasks"
        subtitle="Filter your work by status or kebele/location, group by place, or open field GPS directions on mobile."
      />

      <div className="card mb-5 flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Task filters">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`btn btn-sm ${filter === item.id ? "btn-primary" : "btn-ghost"}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="wt-loc-filter" className="sr-only">
              Filter by location or kebele
            </label>
            <select
              id="wt-loc-filter"
              aria-label="Filter by location"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium focus:border-civic"
            >
              <option value="all">All locations ({tasks.length})</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div
            className="inline-flex rounded-full border border-line bg-surface p-0.5"
            role="group"
            aria-label="View tasks as"
          >
            {(
              [
                ["list", "List"],
                ["by_location", "By location"],
                ["map", "Map"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  viewMode === mode ? "bg-civic text-white" : "text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4">
          <Alert tone="error" role="alert">
            {error}
          </Alert>
        </div>
      )}

      {visibleTasks.length === 0 ? (
        <div className="card p-6 text-center text-muted">No tasks match this filter.</div>
      ) : viewMode === "by_location" ? (
        <div className="space-y-6">
          {groupedByLocation.map(([locationName, groupTasks]) => {
            const firstCoord = groupTasks.find(
              (t) => t.lat !== undefined && t.lng !== undefined
            );
            return (
              <section key={locationName} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Icon name="pin" className="h-4 w-4 text-civic" />
                    <h2 className="font-bold text-ink">{locationName}</h2>
                    <span className="pill bg-civic-soft text-civic-dark">
                      {groupTasks.length} {groupTasks.length === 1 ? "task" : "tasks"}
                    </span>
                  </div>
                  {firstCoord && firstCoord.lat !== undefined && firstCoord.lng !== undefined && (
                    <a
                      href={directionsLink(firstCoord.lat, firstCoord.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      Get directions
                    </a>
                  )}
                </div>
                <ul className="grid gap-4 md:grid-cols-2">
                  {groupTasks.map((task) => (
                    <li key={task.id}>
                      <TaskCard task={task} onStartTask={startTask} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : viewMode === "map" ? (
        <div className="space-y-4">
          {tasksWithCoords.length === 0 ? (
            <div className="card rounded-2xl p-6 text-center text-sm text-muted">
              None of these tasks have exact GPS coordinates pinned yet. Use{" "}
              <button
                type="button"
                onClick={() => setViewMode("by_location")}
                className="link font-semibold"
              >
                By location
              </button>{" "}
              to view tasks grouped by kebele and place name.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {tasksWithCoords.map((t) => (
                <div key={t.id} className="card space-y-3 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-civic">{t.id}</p>
                      <h2 className="font-bold text-ink">{t.title}</h2>
                      <p className="text-xs text-muted">{t.area}</p>
                    </div>
                    <a
                      href={directionsLink(t.lat!, t.lng!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm shrink-0"
                    >
                      Directions
                    </a>
                  </div>
                  <SpotMap lat={t.lat!} lng={t.lng!} label={`Map for ${t.title}`} />
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span className="font-mono">
                      {t.lat!.toFixed(5)}, {t.lng!.toFixed(5)}
                    </span>
                    <a
                      href={mapLink(t.lat!, t.lng!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      Open in OpenStreetMap
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {visibleTasks.map((task) => (
            <li key={task.id}>
              <TaskCard task={task} onStartTask={startTask} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
