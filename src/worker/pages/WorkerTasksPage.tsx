<<<<<<< HEAD
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "../../components/icons";
import { TaskCard } from "../components/TaskCard";
import { useWorkerAuth } from "../context/WorkerAuthContext";
import { useWorkerData } from "../context/WorkerDataContext";
import type { TaskPriority, TaskStatus, WorkerCategory } from "../types/worker";
import { isTaskOverdue } from "../utils/storage";

type StatusFilter = "all" | TaskStatus | "overdue";
type PriorityFilter = "all" | TaskPriority;
type CategoryFilter = "all" | WorkerCategory;
type SortKey = "due_asc" | "priority_desc" | "updated_desc";

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function WorkerTasksPage() {
  const { worker } = useWorkerAuth();
  const { loading, tasks, updateTaskProgress } = useWorkerData();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStatus = (searchParams.get("status") as StatusFilter | null) ?? "all";
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatus);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("due_asc");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const paramStatus = searchParams.get("status") as StatusFilter | null;
    if (paramStatus) setStatusFilter(paramStatus);
  }, [searchParams]);

  const filteredTasks = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return [...tasks]
      .filter((task) => {
        if (statusFilter === "overdue") {
          if (!isTaskOverdue(task.dueDate, task.status)) return false;
        } else if (statusFilter !== "all" && task.status !== statusFilter) {
          return false;
        }

        if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
        if (categoryFilter !== "all" && task.category !== categoryFilter) return false;

        if (needle) {
          const hay = [
            task.id,
            task.reportRef,
            task.title,
            task.description,
            task.area,
            task.addressDetails,
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "priority_desc") {
          return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        }
        if (sortBy === "updated_desc") {
          return +new Date(b.updatedAt) - +new Date(a.updatedAt);
        }
        return +new Date(a.dueDate) - +new Date(b.dueDate);
      });
  }, [tasks, statusFilter, priorityFilter, categoryFilter, query, sortBy]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    priorityFilter !== "all" ||
    categoryFilter !== "all" ||
    Boolean(query.trim());

  const clearFilters = () => {
    setStatusFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setQuery("");
    setSearchParams({});
  };

  const statusTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: tasks.length },
    { key: "pending", label: "Pending", count: tasks.filter((t) => t.status === "pending").length },
    {
      key: "in_progress",
      label: "In Progress",
      count: tasks.filter((t) => t.status === "in_progress").length,
    },
    { key: "on_hold", label: "On Hold", count: tasks.filter((t) => t.status === "on_hold").length },
    {
      key: "completed",
      label: "Completed",
      count: tasks.filter((t) => t.status === "completed").length,
    },
    {
      key: "overdue",
      label: "Overdue",
      count: tasks.filter((t) => isTaskOverdue(t.dueDate, t.status)).length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Assigned Tasks
          </h1>
          <p className="mt-1 text-sm text-muted">
            Filter, prioritize, and open field assignments assigned to you.
          </p>
        </div>
        <p className="text-sm font-semibold text-muted" aria-live="polite">
          Showing {filteredTasks.length} of {tasks.length} tasks
        </p>
      </div>

      {/* Filter Bar */}
      <section className="card rounded-2xl p-5" aria-label="Task filters">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(tab.key);
                  if (tab.key === "all") setSearchParams({});
                  else setSearchParams({ status: tab.key });
                }}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-civic text-white"
                    : "border border-line bg-paper text-ink hover:bg-civic-soft"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    active ? "bg-white/20 text-white" : "bg-surface text-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <label htmlFor="worker-tasks-search" className="mb-1 block text-xs font-semibold text-muted">
              Search tasks
            </label>
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              />
              <input
                id="worker-tasks-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ID, area, title, ref..."
                className="input pl-9 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="worker-tasks-priority" className="mb-1 block text-xs font-semibold text-muted">
              Priority
            </label>
            <select
              id="worker-tasks-priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
              className="input text-sm"
            >
              <option value="all">All priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div>
            <label htmlFor="worker-tasks-category" className="mb-1 block text-xs font-semibold text-muted">
              Category
            </label>
            <select
              id="worker-tasks-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className="input text-sm"
            >
              <option value="all">All categories</option>
              <option value="electricity">Electricity</option>
              <option value="water">Water Supply</option>
              <option value="telecom">Telecommunications</option>
              <option value="infrastructure">Roads & Infrastructure</option>
            </select>
          </div>

          <div>
            <label htmlFor="worker-tasks-sort" className="mb-1 block text-xs font-semibold text-muted">
              Sort by
            </label>
            <select
              id="worker-tasks-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="input text-sm"
            >
              <option value="due_asc">Due date (soonest first)</option>
              <option value="priority_desc">Priority (highest first)</option>
              <option value="updated_desc">Recently updated</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={clearFilters} className="link text-sm">
              Clear all filters
            </button>
          </div>
        )}
      </section>

      {/* Task Grid */}
      {loading ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-sm text-muted">Loading assigned tasks...</p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="card rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-ink">No tasks match your current filters.</p>
          <p className="mt-1 text-sm text-muted">
            Try clearing your search or selecting a different status filter.
          </p>
          {hasActiveFilters && (
            <button type="button" onClick={clearFilters} className="btn btn-secondary btn-sm mt-4">
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              compact={worker?.preferences.compactTaskCards}
              onStartTask={(taskId) => {
                void updateTaskProgress({
                  taskId,
                  status: "in_progress",
                  progressPercent: Math.max(task.progressPercent, 15),
                  note: "Started field work from Assigned Tasks.",
                });
              }}
            />
          ))}
        </div>
=======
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
>>>>>>> main
      )}
    </div>
  );
}
