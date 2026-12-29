import { httpResource } from '@angular/common/http';
import { afterNextRender, afterRenderEffect, Component, computed, ElementRef, inject, Injector, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiPaths } from 'qubefin-core';
import { IEmployeeHierarchy, IEmployeeHierarchyNode } from '../../models/employee-hierarchy';

// One colour per level of the chart, from the top (MD) down
const LEVEL_COLORS = [
  { bar: 'bg-violet-500', avatar: 'from-violet-500 to-fuchsia-500', ring: 'hover:ring-violet-300 dark:hover:ring-violet-500/60', badge: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  { bar: 'bg-indigo-500', avatar: 'from-indigo-500 to-blue-500', ring: 'hover:ring-indigo-300 dark:hover:ring-indigo-500/60', badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  { bar: 'bg-sky-500', avatar: 'from-sky-500 to-cyan-500', ring: 'hover:ring-sky-300 dark:hover:ring-sky-500/60', badge: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  { bar: 'bg-teal-500', avatar: 'from-teal-500 to-emerald-500', ring: 'hover:ring-teal-300 dark:hover:ring-teal-500/60', badge: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
  { bar: 'bg-amber-500', avatar: 'from-amber-500 to-orange-500', ring: 'hover:ring-amber-300 dark:hover:ring-amber-500/60', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  { bar: 'bg-rose-500', avatar: 'from-rose-500 to-pink-500', ring: 'hover:ring-rose-300 dark:hover:ring-rose-500/60', badge: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
];

@Component({
  selector: 'qfin-my-team-component',
  imports: [LucideDynamicIcon, NgTemplateOutlet, MatTooltipModule, DecimalPipe],
  templateUrl: './my-team-component.html',
  styleUrl: './my-team-component.css',
})
export class MyTeamComponent {
  // Set when opened from the employee list; empty means the logged-in employee
  readonly employeeId = input<string | null>(null);

  readonly hierarchyResource = httpResource<IEmployeeHierarchy | null>(() => {
    const id = this.employeeId();
    return `${ApiPaths.HRMS}/employees/hierarchy${id ? `/${id}` : ''}`;
  });

  readonly root = computed(() => this.hierarchyResource.value()?.root);
  readonly startId = computed(() => this.hierarchyResource.value()?.employeeId ?? null);

  // The API returns the superiors as a single chain above the employee's node
  readonly superiors = computed(() => {
    const nodes = new Set<IEmployeeHierarchyNode>();
    for (let node = this.root(); node && !this.hasStart(node); node = node.children[0]) {
      nodes.add(node);
    }
    return nodes;
  });

  readonly startNode = computed(() => {
    let node = this.root();
    while (node && !this.hasStart(node)) node = node.children[0];
    return node;
  });

  // People below each node, for the team badges
  readonly teamSizes = computed(() => {
    const sizes = new Map<IEmployeeHierarchyNode, number>();
    const count = (node: IEmployeeHierarchyNode): number => {
      const size = node.children.reduce((sum, child) => sum + child.members.length + count(child), 0);
      sizes.set(node, size);
      return size;
    };
    const root = this.root();
    if (root) count(root);
    return sizes;
  });

  readonly teamSize = computed(() => this.teamSizes().get(this.startNode()!) ?? 0);

  readonly departments = computed(() => this.hierarchyResource.value()?.departments ?? []);
  readonly view = signal<'chart' | 'departments'>('chart');

  // Opened cards; starts with the employee's own line and direct team only
  readonly expanded = linkedSignal(() => this.ownLine());

  readonly zoom = signal(1);
  private readonly injector = inject(Injector);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly chart = viewChild<ElementRef<HTMLElement>>('chart');

  constructor() {
    // Fit the chart and bring the employee's own card into view once it is drawn
    afterRenderEffect(() => {
      this.root();
      if (this.chart()) untracked(() => this.fit());
    });
  }

  // Opening a card closes the other teams on its level, so the chart stays narrow
  protected toggle(node: IEmployeeHierarchyNode, siblings: IEmployeeHierarchyNode[], event: Event) {
    if (!node.children.length) return;
    const card = event.currentTarget as HTMLElement;
    this.expanded.update((current) => {
      const next = new Set(current);
      const open = !next.has(node);
      siblings.forEach((sibling) => next.delete(sibling));
      if (open) next.add(node);
      else next.delete(node);
      return next;
    });
    afterNextRender(() => this.scrollTo(card, 'smooth'), { injector: this.injector });
  }

  protected expandAll() {
    this.expanded.set(new Set(this.teamSizes().keys()));
    afterNextRender(() => this.scrollToStart('instant'), { injector: this.injector });
  }

  protected reset() {
    this.expanded.set(this.ownLine());
    afterNextRender(() => this.fit(), { injector: this.injector });
  }

  protected scrollToStart(behavior: ScrollBehavior = 'smooth') {
    const card = this.chart()?.nativeElement.querySelector<HTMLElement>('[data-start]');
    if (card) this.scrollTo(card, behavior);
  }

  // Zooms out, as far as it stays readable, so that the whole width is visible
  private fit() {
    const container = this.scroller()?.nativeElement;
    const chart = this.chart()?.nativeElement;
    if (!container || !chart) return;
    // 32px padding, less 1px so that rounding does not shrink a chart that already fits
    const available = container.getBoundingClientRect().width - (container.offsetWidth - container.clientWidth) - 31;
    const ratio = available / (chart.getBoundingClientRect().width / this.zoom());
    this.zoom.set(Math.min(1, Math.max(0.6, Math.floor(ratio * 20) / 20)));
    afterNextRender(() => this.scrollToStart('instant'), { injector: this.injector });
  }

  // Centres the card, near the top so that its team shows below it
  private scrollTo(card: HTMLElement, behavior: ScrollBehavior) {
    const container = this.scroller()?.nativeElement;
    if (!container) return;
    const box = container.getBoundingClientRect();
    const target = card.getBoundingClientRect();
    container.scrollTo({
      top: container.scrollTop + target.top - box.top - 16,
      left: container.scrollLeft + target.left - box.left - (box.width - target.width) / 2,
      behavior,
    });
  }

  protected changeZoom(step: number) {
    this.zoom.update((zoom) => Math.min(1.5, Math.max(0.5, Math.round((zoom + step) * 10) / 10)));
  }

  protected color(level: number) {
    return LEVEL_COLORS[level % LEVEL_COLORS.length];
  }

  protected cardClass(node: IEmployeeHierarchyNode, level: number) {
    const card = node.vacantUnit
      ? 'border-2 border-dashed border-amber-400 bg-amber-50 dark:bg-slate-900 hover:ring-amber-300'
      : `bg-white dark:bg-slate-900 ${this.color(level).ring} ${node === this.startNode() ? 'ring-2 ring-primary-500' : 'border border-slate-200 dark:border-slate-700'}`;
    return this.superiors().has(node) ? `${card} opacity-80` : card;
  }

  protected teams(node: IEmployeeHierarchyNode) {
    return node.children.filter((child) => !this.isStaff(child));
  }

  protected staff(node: IEmployeeHierarchyNode) {
    return node.children.filter((child) => this.isStaff(child));
  }

  private isStaff(node: IEmployeeHierarchyNode) {
    return !node.children.length && node.members.length === 1 && !node.department;
  }

  private ownLine() {
    const nodes = new Set(this.superiors());
    const start = this.startNode();
    if (start) nodes.add(start);
    return nodes;
  }

  private hasStart(node: IEmployeeHierarchyNode) {
    return node.members.some((member) => member.id === this.startId());
  }

  protected initials(name: string) {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }
}
