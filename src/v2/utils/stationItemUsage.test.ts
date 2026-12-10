import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveStationDocumentContext,
  resolveKeyScanRitual,
  getEffectiveUsedItemIds,
  resolveInventoryItemStatus,
  resolveRoomScannerCost,
} from './stationItemUsage.ts';
import { ACT1_HOTSPOTS, ACT1_ITEMS } from '../data/act1Data.ts';
import { SALLE2_HOTSPOTS, SALLE2_ITEMS } from '../data/act2CoreData.ts';
import { SALLE3_HOTSPOTS, SALLE3_ITEMS } from '../data/act2GovData.ts';
import { SALLE4_HOTSPOTS, SALLE4_ITEMS } from '../data/act3SymbioseData.ts';

describe('stationItemUsage', () => {
  it('triggers key scan ritual on first access to tablet after collecting badge-clara', () => {
    const tabletHotspot = ACT1_HOTSPOTS.find((h) => h.id === 'station-n1')!;

    // Before collecting badge -> no ritual (station is locked)
    const beforeCollect = resolveKeyScanRitual({
      hotspot: tabletHotspot,
      roomItems: ACT1_ITEMS,
      collectedItems: [],
      usedItemIds: [],
      currentLevel: 1,
      roomCompleted: false,
    });
    assert.equal(beforeCollect.shouldPlayRitual, false);
    assert.equal(beforeCollect.keyItem, null);

    // First click after collecting badge -> ritual plays!
    const firstAccess = resolveKeyScanRitual({
      hotspot: tabletHotspot,
      roomItems: ACT1_ITEMS,
      collectedItems: ['badge-clara'],
      usedItemIds: [],
      currentLevel: 1,
      roomCompleted: false,
    });
    assert.equal(firstAccess.shouldPlayRitual, true);
    assert.equal(firstAccess.keyItem?.id, 'badge-clara');

    // Subsequent click after badge is marked used -> no repeat ritual
    const secondAccess = resolveKeyScanRitual({
      hotspot: tabletHotspot,
      roomItems: ACT1_ITEMS,
      collectedItems: ['badge-clara'],
      usedItemIds: ['badge-clara'],
      currentLevel: 1,
      roomCompleted: false,
    });
    assert.equal(secondAccess.shouldPlayRitual, false);

    // If level 1 is already solved -> no ritual
    const afterSolved = resolveKeyScanRitual({
      hotspot: tabletHotspot,
      roomItems: ACT1_ITEMS,
      collectedItems: ['badge-clara'],
      usedItemIds: [],
      currentLevel: 2,
      roomCompleted: false,
    });
    assert.equal(afterSolved.shouldPlayRitual, false);
  });

  it('marks key item as effectively used once the required puzzle level is passed or explicitly used', () => {
    const atLevel1Unused = getEffectiveUsedItemIds({
      roomItems: ACT1_ITEMS,
      roomHotspots: ACT1_HOTSPOTS,
      collectedItems: ['badge-clara'],
      explicitUsedIds: [],
      currentLevel: 1,
      roomCompleted: false,
    });
    assert.deepEqual(atLevel1Unused, []);

    const atLevel1Explicit = getEffectiveUsedItemIds({
      roomItems: ACT1_ITEMS,
      roomHotspots: ACT1_HOTSPOTS,
      collectedItems: ['badge-clara'],
      explicitUsedIds: ['badge-clara'],
      currentLevel: 1,
      roomCompleted: false,
    });
    assert.deepEqual(atLevel1Explicit, ['badge-clara']);

    const atLevel2Auto = getEffectiveUsedItemIds({
      roomItems: ACT1_ITEMS,
      roomHotspots: ACT1_HOTSPOTS,
      collectedItems: ['badge-clara'],
      explicitUsedIds: [],
      currentLevel: 2,
      roomCompleted: false,
    });
    assert.deepEqual(atLevel2Auto, ['badge-clara']);
  });

  it('resolves linked clue documents and missing room documents for each station across all 4 rooms', () => {
    // Level 1: badge-clara is a key item, not a clue document
    const n1Ctx = resolveStationDocumentContext(
      1,
      ACT1_ITEMS,
      ACT1_HOTSPOTS,
      ['badge-clara']
    );
    assert.equal(n1Ctx.requiredKeyItem?.id, 'badge-clara');
    assert.equal(n1Ctx.linkedItems.length, 0);

    // Level 2: note-vannes is linked to Level 2
    const n2Missing = resolveStationDocumentContext(
      2,
      ACT1_ITEMS,
      ACT1_HOTSPOTS,
      ['badge-clara']
    );
    assert.equal(n2Missing.linkedItems.length, 1);
    assert.equal(n2Missing.collectedLinkedItems.length, 0);
    assert.equal(n2Missing.missingLinkedItems[0].id, 'note-vannes');

    const n2Collected = resolveStationDocumentContext(
      2,
      ACT1_ITEMS,
      ACT1_HOTSPOTS,
      ['badge-clara', 'note-vannes']
    );
    assert.equal(n2Collected.collectedLinkedItems.length, 1);
    assert.equal(n2Collected.collectedLinkedItems[0].id, 'note-vannes');
    assert.equal(n2Collected.missingLinkedItems.length, 0);

    // Level 8: schema-chaleur (relatedLevel: 8)
    const n8Ctx = resolveStationDocumentContext(
      8,
      SALLE2_ITEMS,
      SALLE2_HOTSPOTS,
      ['schema-chaleur']
    );
    assert.equal(n8Ctx.collectedLinkedItems.length, 1);
    assert.equal(n8Ctx.collectedLinkedItems[0].id, 'schema-chaleur');

    // Level 9: two linked documents (audit-stockage + rapport-quartier-nord)
    const n9Partial = resolveStationDocumentContext(
      9,
      SALLE3_ITEMS,
      SALLE3_HOTSPOTS,
      ['audit-stockage']
    );
    assert.equal(n9Partial.linkedItems.length, 2);
    assert.equal(n9Partial.collectedLinkedItems.length, 1);
    assert.equal(n9Partial.missingLinkedItems.length, 1);
    assert.equal(n9Partial.missingLinkedItems[0].id, 'rapport-quartier-nord');

    // Level 13: guide-prompt-sobre
    const n13Ctx = resolveStationDocumentContext(
      13,
      SALLE4_ITEMS,
      SALLE4_HOTSPOTS,
      []
    );
    assert.equal(n13Ctx.missingLinkedItems.length, 1);
    assert.equal(n13Ctx.missingLinkedItems[0].id, 'guide-prompt-sobre');
  });

  it('resolves inventory item lifecycle statuses (uncollected, key-ready, key-used, clue-active, clue-resolved, lore)', () => {
    const badge = ACT1_ITEMS.find((i) => i.id === 'badge-clara')!;
    const noteVannes = ACT1_ITEMS.find((i) => i.id === 'note-vannes')!;
    const plansBassin = ACT1_ITEMS.find((i) => i.id === 'rapport-bassin')!;

    assert.equal(
      resolveInventoryItemStatus({
        item: badge,
        isCollected: false,
        usedItemIds: [],
        currentLevel: 1,
        roomCompleted: false,
      }),
      'uncollected'
    );

    assert.equal(
      resolveInventoryItemStatus({
        item: badge,
        isCollected: true,
        usedItemIds: [],
        currentLevel: 1,
        roomCompleted: false,
      }),
      'key-ready'
    );

    assert.equal(
      resolveInventoryItemStatus({
        item: badge,
        isCollected: true,
        usedItemIds: ['badge-clara'],
        currentLevel: 1,
        roomCompleted: false,
      }),
      'key-used'
    );

    // Clue collected before its level -> lore/collected archive until active
    assert.equal(
      resolveInventoryItemStatus({
        item: noteVannes,
        isCollected: true,
        usedItemIds: [],
        currentLevel: 1,
        roomCompleted: false,
      }),
      'lore'
    );

    // Clue on its exact active level -> clue-active
    assert.equal(
      resolveInventoryItemStatus({
        item: noteVannes,
        isCollected: true,
        usedItemIds: [],
        currentLevel: 2,
        roomCompleted: false,
      }),
      'clue-active'
    );

    // Clue after its level is completed -> clue-resolved
    assert.equal(
      resolveInventoryItemStatus({
        item: noteVannes,
        isCollected: true,
        usedItemIds: [],
        currentLevel: 3,
        roomCompleted: false,
      }),
      'clue-resolved'
    );

    // General lore item without relatedLevel stays lore
    assert.equal(
      resolveInventoryItemStatus({
        item: plansBassin,
        isCollected: true,
        usedItemIds: [],
        currentLevel: 3,
        roomCompleted: true,
      }),
      'lore'
    );
  });

  it('grants 1 free scan per room then charges 15 pts only while room is active and items remain', () => {
    assert.equal(resolveRoomScannerCost({ scanCountInRoom: 0, remainingCluesCount: 2 }), 0);
    assert.equal(resolveRoomScannerCost({ scanCountInRoom: 1, remainingCluesCount: 2 }), 15);
    assert.equal(resolveRoomScannerCost({ scanCountInRoom: 4, remainingCluesCount: 1 }), 15);
    assert.equal(
      resolveRoomScannerCost({ scanCountInRoom: 2, remainingCluesCount: 0 }),
      0
    );
    assert.equal(
      resolveRoomScannerCost({ scanCountInRoom: 2, roomCompleted: true, remainingCluesCount: 2 }),
      0
    );
    assert.equal(
      resolveRoomScannerCost({ scanCountInRoom: 3, visitMode: true, remainingCluesCount: 2 }),
      0
    );
    assert.equal(
      resolveRoomScannerCost({ scanCountInRoom: 3, isDevMode: true, remainingCluesCount: 2 }),
      0
    );
  });
});


