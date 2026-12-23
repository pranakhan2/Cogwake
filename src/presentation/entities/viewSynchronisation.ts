// Keeps a collection of drawn views in step with a collection of entities:
// a new entity gets a view, a vanished entity's view is removed and freed.

import type { Group, Object3D } from 'three';
import type { Selection } from '../../session/InteractionState';

export interface EntityView {
  readonly object: Object3D;
  dispose(): void;
}

export function synchroniseViews<Entity, View extends EntityView>(
  views: Map<string, View>,
  entities: Readonly<Record<string, Entity>>,
  createView: (entity: Entity) => View,
  parent: Group,
  /** False for a view that no longer shows what the entity has become: it is replaced. */
  stillShows: (view: View, entity: Entity) => boolean = () => true,
): void {
  for (const [id, view] of views) {
    const entity = entities[id];
    if (entity === undefined || !stillShows(view, entity)) {
      parent.remove(view.object);
      view.dispose();
      views.delete(id);
    }
  }
  for (const [id, entity] of Object.entries(entities)) {
    if (!views.has(id)) {
      const view = createView(entity);
      views.set(id, view);
      parent.add(view.object);
    }
  }
}

/** Tags a model so a tap on any of its meshes selects the entity it shows. */
export function markSelectable(object: Object3D, selection: Selection): void {
  object.userData.selection = selection;
}

/** The selection a tapped mesh stands for, found by walking up to the tagged model root. */
export function selectionOf(object: Object3D | null): Selection | null {
  for (let current = object; current !== null; current = current.parent) {
    const selection = current.userData.selection as Selection | undefined;
    if (selection !== undefined) {
      return selection;
    }
  }
  return null;
}

export function disposeAll(views: Map<string, EntityView>, parent: Group): void {
  for (const view of views.values()) {
    parent.remove(view.object);
    view.dispose();
  }
  views.clear();
}
