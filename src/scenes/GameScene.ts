import Phaser from 'phaser';
import { toDisplayLayer, layerToHex } from '../core/color';
import { createGrid, eraseBrushFromGrid, getBrushCells, type BrushPlacement } from '../core/grid';
import { scoreLevel } from '../core/scoring';
import { loadSave, persistSave, updateLevelProgress } from '../core/save';
import type { BrushDef, LevelDef, SaveData } from '../core/types';
import { getBrushById } from '../data/brushes';
import { levels } from '../data/levels';
import { getQuoteById } from '../data/quotes';

interface PlacementState {
  brush: BrushDef;
  x: number;
  y: number;
  rotationStep: 0 | 1 | 2 | 3;
}

interface UndoSnapshot {
  paintGrid: Uint8Array;
  remainingLeaves: Record<string, number>;
  selectedLeafId: string;
  currentRotationStep: 0 | 1 | 2 | 3;
  activePlacement: PlacementState | null;
  placementHasBoardPosition: boolean;
}

const DISPLAY_LEVEL_COUNT = 15;

let BOARD_SIZE = 1440;
let BOARD_X = 120;
let BOARD_Y = 180;

let LEVEL_GRID_X = BOARD_X + BOARD_SIZE + 64;
let LEVEL_GRID_Y = BOARD_Y + 39;

let INVENTORY_AREA_X = BOARD_X;
let INVENTORY_AREA_Y = BOARD_Y + BOARD_SIZE + 36;
let INVENTORY_AREA_WIDTH = BOARD_SIZE;
let INVENTORY_AREA_HEIGHT = 820;
let INVENTORY_Y = INVENTORY_AREA_Y + 188;

let ROTATE_BTN_X = BOARD_X + BOARD_SIZE + 62;
let ROTATE_LEFT_Y = BOARD_Y + BOARD_SIZE - 184;
let ROTATE_RIGHT_Y = BOARD_Y + BOARD_SIZE - 52;
let HINT_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 170;
let RESET_BTN_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 104;
let QUOTE_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 20;
let TITLE_Y = BOARD_Y - 120;
let STATUS_Y = BOARD_Y - 38;
let LEVEL_CELL_SIZE = 78;
let LEVEL_CELL_GAP = 18;

export class GameScene extends Phaser.Scene {
  private levelIndex = 0;

  private paintGrid: Uint8Array = createGrid(20, 20);
  private level: LevelDef = levels[0];

  private boardGraphics!: Phaser.GameObjects.Graphics;
  private cursorGraphics!: Phaser.GameObjects.Graphics;

  private titleText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private quoteText!: Phaser.GameObjects.Text;

  private selectedLeafId = '';
  private remainingLeaves: Record<string, number> = {};
  private currentRotationStep: 0 | 1 | 2 | 3 = 0;

  private activePlacement: PlacementState | null = null;
  private placementHasBoardPosition = false;
  private scorePassed = false;
  private stepHistory: UndoSnapshot[] = [];

  private saveData: SaveData = {
    unlockedLevel: 1,
    bestStarsByLevel: {},
    updatedAt: '',
  };

  private levelUiObjects: Phaser.GameObjects.GameObject[] = [];
  private inventoryUiObjects: Phaser.GameObjects.GameObject[] = [];
  private completionUiObjects: Phaser.GameObjects.GameObject[] = [];
  private failureUiObjects: Phaser.GameObjects.GameObject[] = [];
  private failedNoLeaves = false;

  private viewMinX = 0;
  private viewMaxX = 0;
  private viewMinY = 0;
  private viewMaxY = 0;
  private viewWidthCells = 0;
  private viewHeightCells = 0;
  private viewCellSize = 0;
  private viewOriginX = BOARD_X;
  private viewOriginY = BOARD_Y;

  constructor() {
    super('GameScene');
  }

  private computeLayout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padding = 48;
    const sideGap = 24;
    const headerHeight = 150;
    const boardTopGap = 24;
    const inventoryMinHeight = 820;

    LEVEL_CELL_SIZE = 78;
    LEVEL_CELL_GAP = 18;

    const sidePanelWidth = 3 * LEVEL_CELL_SIZE + 2 * LEVEL_CELL_GAP;
    const maxBoardByWidth = width - padding * 2 - sideGap - sidePanelWidth;
    const maxBoardByHeight = height - padding * 2 - headerHeight - boardTopGap - inventoryMinHeight;
    BOARD_SIZE = Math.floor(Math.min(1440, maxBoardByWidth, maxBoardByHeight));

    const totalTopWidth = BOARD_SIZE + sideGap + sidePanelWidth;
    BOARD_X = Math.floor((width - totalTopWidth) / 2);
    BOARD_Y = padding + headerHeight;
    TITLE_Y = BOARD_Y - 120;
    STATUS_Y = BOARD_Y - 38;

    LEVEL_GRID_X = BOARD_X + BOARD_SIZE + sideGap + LEVEL_CELL_SIZE / 2;
    LEVEL_GRID_Y = BOARD_Y + LEVEL_CELL_SIZE / 2;

    INVENTORY_AREA_X = BOARD_X;
    INVENTORY_AREA_Y = BOARD_Y + BOARD_SIZE + 36;
    INVENTORY_AREA_WIDTH = BOARD_SIZE;
    INVENTORY_AREA_HEIGHT = Math.max(760, Math.floor(height - INVENTORY_AREA_Y - padding));
    INVENTORY_Y = INVENTORY_AREA_Y + Math.min(260, Math.floor(INVENTORY_AREA_HEIGHT * 0.33));

    // Keep rotate controls tight to the board's right border and bottom-aligned.
    ROTATE_BTN_X = BOARD_X + BOARD_SIZE + 62;
    ROTATE_RIGHT_Y = BOARD_Y + BOARD_SIZE - 52;
    ROTATE_LEFT_Y = ROTATE_RIGHT_Y - 132;

    HINT_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 170;
    RESET_BTN_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 104;
    QUOTE_Y = INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT - 20;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0xe7f1df);
    this.saveData = loadSave();
    this.computeLayout();

    this.boardGraphics = this.add.graphics();
    this.cursorGraphics = this.add.graphics();
    this.add
      .rectangle(
        INVENTORY_AREA_X + INVENTORY_AREA_WIDTH / 2,
        INVENTORY_AREA_Y + INVENTORY_AREA_HEIGHT / 2,
        INVENTORY_AREA_WIDTH,
        INVENTORY_AREA_HEIGHT,
        0xe5e8e6,
        0.24,
      )
      .setStrokeStyle(1, 0xc6ccc8, 0.65);

    this.titleText = this.add
      .text(BOARD_X + BOARD_SIZE / 2, TITLE_Y, '', {
        color: '#1a2f22',
        fontSize: '78px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
        fontStyle: '700',
      })
      .setOrigin(0.5, 0.5);

    this.statusText = this.add
      .text(BOARD_X + BOARD_SIZE / 2, STATUS_Y, '', {
        color: '#2d4436',
        fontSize: '30px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      })
      .setOrigin(0.5, 0.5);

    this.hintText = this.add
      .text(BOARD_X + BOARD_SIZE / 2, HINT_Y, '', {
        color: '#1d3323',
        fontSize: '26px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      })
      .setOrigin(0.5, 0.5);

    this.quoteText = this.add
      .text(BOARD_X + BOARD_SIZE / 2, QUOTE_Y, '', {
        color: '#3a2d56',
        fontSize: '28px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
        wordWrap: { width: INVENTORY_AREA_WIDTH },
        align: 'center',
      })
      .setOrigin(0.5, 0.5);

    this.createActionButtons();

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);

    this.loadLevel(0);
  }

  private createActionButtons(): void {
    const centerX = BOARD_X + BOARD_SIZE / 2;
    const undoBtnY = ROTATE_LEFT_Y - 132;

    const undoBtn = this.add.circle(ROTATE_BTN_X, undoBtnY, 52, 0xbfd6e8).setStrokeStyle(1, 0x7e95a5);
    this.add
      .text(ROTATE_BTN_X, undoBtnY, '后退\n一步', {
        color: '#1f2c31',
        fontSize: '22px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
        align: 'center',
      })
      .setOrigin(0.5, 0.5);
    undoBtn.setInteractive({ useHandCursor: true });
    undoBtn.on('pointerdown', () => this.undoLastStep());

    const leftCircle = this.add.circle(ROTATE_BTN_X, ROTATE_LEFT_Y, 52, 0xcfd3d4).setStrokeStyle(1, 0x8d9394);
    this.add
      .text(ROTATE_BTN_X, ROTATE_LEFT_Y, '左旋', {
        color: '#1f2c31',
        fontSize: '30px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      })
      .setOrigin(0.5, 0.5);
    leftCircle.setInteractive({ useHandCursor: true });
    leftCircle.on('pointerdown', () => this.rotateCurrent(-1));

    const rightCircle = this.add
      .circle(ROTATE_BTN_X, ROTATE_RIGHT_Y, 52, 0xcfd3d4)
      .setStrokeStyle(1, 0x8d9394);
    this.add
      .text(ROTATE_BTN_X, ROTATE_RIGHT_Y, '右旋', {
        color: '#1f2c31',
        fontSize: '30px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      })
      .setOrigin(0.5, 0.5);
    rightCircle.setInteractive({ useHandCursor: true });
    rightCircle.on('pointerdown', () => this.rotateCurrent(1));

    const resetBtn = this.add.rectangle(centerX, RESET_BTN_Y, 300, 92, 0xcdcfd0).setStrokeStyle(1, 0x9fa4a6);
    this.add
      .text(centerX, RESET_BTN_Y, '重置关卡', {
        color: '#1d2529',
        fontSize: '38px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      })
      .setOrigin(0.5, 0.5);
    resetBtn.setInteractive({ useHandCursor: true });
    resetBtn.on('pointerdown', () => {
      this.resetCurrentLevelProgress();
    });
  }

  private renderLevelButtons(): void {
    this.levelUiObjects.forEach((obj) => obj.destroy());
    this.levelUiObjects = [];

    const cellSize = LEVEL_CELL_SIZE;
    const gap = LEVEL_CELL_GAP;
    const cols = 3;

    for (let i = 0; i < DISPLAY_LEVEL_COUNT; i += 1) {
      const row = Math.floor(i / cols);
      const col = i % cols;

      const x = LEVEL_GRID_X + col * (cellSize + gap);
      const y = LEVEL_GRID_Y + row * (cellSize + gap);
      const levelNumber = i + 1;
      const hasLevelData = i < levels.length;
      const unlocked = hasLevelData && levelNumber <= this.saveData.unlockedLevel;

      const box = this.add
        .rectangle(x, y, cellSize, cellSize, unlocked ? 0xc8cbcc : 0xd8d9da)
        .setStrokeStyle(1, unlocked ? 0x999999 : 0xbbbbbb);
      const text = this.add.text(x, y, String(levelNumber), {
        color: '#1f1f1f',
        fontSize: '30px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      });
      text.setOrigin(0.5, 0.5);

      this.levelUiObjects.push(box, text);

      if (unlocked) {
        box.setInteractive({ useHandCursor: true });
        box.on('pointerdown', () => this.loadLevel(i));
      }

      if (hasLevelData && this.saveData.bestStarsByLevel[`level-${levelNumber}`]) {
        const star = this.add.text(x - 26, y + 26, '★', { color: '#6d4f00', fontSize: '22px' });
        this.levelUiObjects.push(star);
      }
    }
  }

  private loadLevel(index: number): void {
    this.levelIndex = index;
    this.level = levels[index];

    this.clearCompletionOverlay();
    this.clearFailureOverlay();
    this.resetCurrentLevelProgress();

    this.titleText.setText(`第${index + 1}关`);
    this.hintText.setText('操作提示：点击叶片后移动到解谜区，点击确认放置。');
  }

  private resetCurrentLevelProgress(): void {
    this.paintGrid = Uint8Array.from(this.level.targetLayerMask);
    this.stepHistory = [];
    this.remainingLeaves = {};
    this.level.leafInventory.forEach((stock) => {
      this.remainingLeaves[stock.leafId] = stock.count;
    });

    this.selectedLeafId = this.firstAvailableLeafId();
    this.currentRotationStep = 0;
    this.activePlacement = null;
    this.placementHasBoardPosition = false;
    this.scorePassed = false;
    this.failedNoLeaves = false;
    this.clearCompletionOverlay();
    this.clearFailureOverlay();
    this.quoteText.setText('');

    this.updateViewProjection();
    this.renderLevelButtons();
    this.renderInventoryPanel();
    this.renderBoard();
    this.renderCursor();
    this.updateStatusBar();
  }

  private firstAvailableLeafId(): string {
    for (const stock of this.level.leafInventory) {
      if ((this.remainingLeaves[stock.leafId] ?? 0) > 0) {
        return stock.leafId;
      }
    }
    return this.level.leafInventory[0]?.leafId ?? '';
  }

  private renderInventoryPanel(): void {
    this.inventoryUiObjects.forEach((obj) => obj.destroy());
    this.inventoryUiObjects = [];

    const count = this.level.leafInventory.length;
    const cardGap = 24;
    const maxInnerWidth = INVENTORY_AREA_WIDTH - 42;
    const baseCardWidth = 320;
    const cardWidth = Math.min(baseCardWidth, Math.floor((maxInnerWidth - (count - 1) * cardGap) / Math.max(count, 1)));
    const cardHeight = Math.floor(cardWidth * 0.95);
    const totalWidth = count * cardWidth + (count - 1) * cardGap;
    const startX = INVENTORY_AREA_X + (INVENTORY_AREA_WIDTH - totalWidth) / 2 + cardWidth / 2;

    this.level.leafInventory.forEach((stock, index) => {
      const x = startX + index * (cardWidth + cardGap);
      const y = INVENTORY_Y;
      const remain = this.remainingLeaves[stock.leafId] ?? 0;
      const selected = stock.leafId === this.selectedLeafId;

      const rect = this.add
        .rectangle(x, y, cardWidth, cardHeight, selected ? 0xc9cccd : 0xd7d8d9)
        .setStrokeStyle(1, remain > 0 ? 0xa2a2a2 : 0xbdbdbd);
      const preview = this.drawLeafPreview(stock.leafId, x, y - 18, remain > 0 ? 0xa5a0a0 : 0x9d9d9d);
      const countText = this.add.text(x, y + cardHeight / 2 - 18, `x${remain}`, {
        color: remain > 0 ? '#2b2b2b' : '#707070',
        fontSize: '36px',
        fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      });
      countText.setOrigin(0.5, 0.5);

      this.inventoryUiObjects.push(rect, preview, countText);

      if (remain > 0) {
        rect.setInteractive({ useHandCursor: true });
        rect.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          this.selectedLeafId = stock.leafId;
          this.activateFloatingLeaf(stock.leafId, pointer.x, pointer.y);
          this.renderInventoryPanel();
        });
      }
    });
  }

  private activateFloatingLeaf(leafId: string, pointerX: number, pointerY: number): void {
    const brush = getBrushById(leafId);
    const onBoard = this.isInsideBoard(pointerX, pointerY);
    const pos = onBoard
      ? this.boardToGrid(pointerX, pointerY)
      : {
          x: Math.floor((this.viewMinX + this.viewMaxX) / 2),
          y: Math.floor((this.viewMinY + this.viewMaxY) / 2),
        };

    this.activePlacement = {
      brush,
      x: pos.x,
      y: pos.y,
      rotationStep: this.currentRotationStep,
    };
    this.placementHasBoardPosition = true;
    this.renderCursor();
  }

  private boardToGrid(pointerX: number, pointerY: number): { x: number; y: number } {
    const gx = Math.floor((pointerX - this.viewOriginX) / this.viewCellSize) + this.viewMinX;
    const gy = Math.floor((pointerY - this.viewOriginY) / this.viewCellSize) + this.viewMinY;
    return {
      x: Phaser.Math.Clamp(gx, this.viewMinX, this.viewMaxX),
      y: Phaser.Math.Clamp(gy, this.viewMinY, this.viewMaxY),
    };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.scorePassed || this.failedNoLeaves) {
      return;
    }

    if (!this.isInsideBoard(pointer.x, pointer.y)) {
      return;
    }

    if (!this.activePlacement) {
      if (!this.selectedLeafId || (this.remainingLeaves[this.selectedLeafId] ?? 0) <= 0) {
        this.selectedLeafId = this.firstAvailableLeafId();
      }
      if (!this.selectedLeafId || (this.remainingLeaves[this.selectedLeafId] ?? 0) <= 0) {
        return;
      }
      this.activateFloatingLeaf(this.selectedLeafId, pointer.x, pointer.y);
    }

    if (!this.activePlacement) {
      return;
    }

    const gridPos = this.boardToGrid(pointer.x, pointer.y);
    this.activePlacement.x = gridPos.x;
    this.activePlacement.y = gridPos.y;
    this.placementHasBoardPosition = true;

    this.tryCommitActivePlacement();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.activePlacement || this.scorePassed) {
      return;
    }

    if (this.isInsideBoard(pointer.x, pointer.y)) {
      const gridPos = this.boardToGrid(pointer.x, pointer.y);
      this.activePlacement.x = gridPos.x;
      this.activePlacement.y = gridPos.y;
      this.placementHasBoardPosition = true;
    } else {
      this.placementHasBoardPosition = false;
    }

    this.renderCursor();
  }

  private rotateCurrent(delta: -1 | 1): void {
    const base = this.activePlacement ? this.activePlacement.rotationStep : this.currentRotationStep;
    const next = (((base + delta) % 4) + 4) % 4 as 0 | 1 | 2 | 3;

    this.currentRotationStep = next;
    if (this.activePlacement) {
      this.activePlacement.rotationStep = next;
      this.placementHasBoardPosition = true;
      this.renderCursor();
    }

    this.updateStatusBar();
  }

  private clonePlacementState(state: PlacementState | null): PlacementState | null {
    if (!state) {
      return null;
    }
    return {
      brush: state.brush,
      x: state.x,
      y: state.y,
      rotationStep: state.rotationStep,
    };
  }

  private undoLastStep(): void {
    if (this.stepHistory.length === 0) {
      this.quoteText.setText('没有可后退的步骤。');
      return;
    }

    const snapshot = this.stepHistory.pop();
    if (!snapshot) {
      return;
    }

    this.paintGrid = Uint8Array.from(snapshot.paintGrid);
    this.remainingLeaves = { ...snapshot.remainingLeaves };
    this.selectedLeafId = snapshot.selectedLeafId;
    this.currentRotationStep = snapshot.currentRotationStep;
    this.activePlacement = this.clonePlacementState(snapshot.activePlacement);
    this.placementHasBoardPosition = snapshot.placementHasBoardPosition;
    this.scorePassed = false;
    this.failedNoLeaves = false;
    this.clearCompletionOverlay();
    this.clearFailureOverlay();
    this.quoteText.setText('');

    this.renderInventoryPanel();
    this.renderBoard();
    this.renderCursor();
    this.updateStatusBar();
  }

  private isPlacementInsideBoard(placement: PlacementState): boolean {
    const cells = getBrushCells(placement.brush, {
      x: placement.x,
      y: placement.y,
      rotationStep: placement.rotationStep,
    });

    return cells.every((point) => point.x >= 0 && point.y >= 0 && point.x < this.level.width && point.y < this.level.height);
  }

  private isPlacementFullyOnTarget(placement: PlacementState): boolean {
    const cells = getBrushCells(placement.brush, {
      x: placement.x,
      y: placement.y,
      rotationStep: placement.rotationStep,
    });

    for (const point of cells) {
      const idx = point.y * this.level.width + point.x;
      if (this.paintGrid[idx] === 0) {
        return false;
      }
    }
    return true;
  }

  private tryCommitActivePlacement(): void {
    if (!this.activePlacement || this.scorePassed || !this.placementHasBoardPosition) {
      return;
    }

    if (!this.isPlacementInsideBoard(this.activePlacement)) {
      this.quoteText.setText('当前叶片有部分超出边界，无法放置。');
      this.renderCursor();
      return;
    }

    if (!this.isPlacementFullyOnTarget(this.activePlacement)) {
      this.quoteText.setText('叶片必须完整覆盖有色区域，不能放在空白格。');
      this.renderCursor();
      return;
    }

    const remain = this.remainingLeaves[this.activePlacement.brush.id] ?? 0;
    if (remain <= 0) {
      this.quoteText.setText('该叶片已用完，请选择其它叶片。');
      return;
    }

    const placement: BrushPlacement = {
      x: this.activePlacement.x,
      y: this.activePlacement.y,
      rotationStep: this.activePlacement.rotationStep,
    };

    this.stepHistory.push({
      paintGrid: Uint8Array.from(this.paintGrid),
      remainingLeaves: { ...this.remainingLeaves },
      selectedLeafId: this.selectedLeafId,
      currentRotationStep: this.currentRotationStep,
      activePlacement: this.clonePlacementState(this.activePlacement),
      placementHasBoardPosition: this.placementHasBoardPosition,
    });

    eraseBrushFromGrid(this.paintGrid, this.level.width, this.level.height, this.activePlacement.brush, placement);

    this.remainingLeaves[this.activePlacement.brush.id] = remain - 1;
    this.currentRotationStep = this.activePlacement.rotationStep;

    if ((this.remainingLeaves[this.selectedLeafId] ?? 0) <= 0) {
      this.selectedLeafId = this.firstAvailableLeafId();
      this.activePlacement = null;
      this.placementHasBoardPosition = false;
    }

    this.renderInventoryPanel();
    this.renderBoard();
    this.renderCursor();
    this.updateStatusBar();
    this.checkWin();
  }

  private hasRemainingLeaves(): boolean {
    return Object.values(this.remainingLeaves).some((count) => count > 0);
  }

  private checkWin(): void {
    const result = scoreLevel(this.level, this.paintGrid);
    const noLeaves = !this.hasRemainingLeaves();

    if (result.passed) {
      this.scorePassed = true;
      this.failedNoLeaves = false;
      this.clearFailureOverlay();
      this.saveData = updateLevelProgress(this.saveData, this.level.id, this.levelIndex + 1, result.stars);
      persistSave(this.saveData);
      this.renderLevelButtons();
      this.showCompletionOverlay(result.stars);
      return;
    }

    if (noLeaves) {
      this.showFailureOverlay();
    }
  }

  private showCompletionOverlay(stars: 1 | 2 | 3): void {
    this.clearCompletionOverlay();
    const quote = getQuoteById(this.level.quoteId);

    const cx = BOARD_X + BOARD_SIZE / 2;
    const cy = BOARD_Y + BOARD_SIZE / 2;

    const dim = this.add.rectangle(cx, cy, BOARD_SIZE, BOARD_SIZE, 0x0f1a12, 0.34);
    const panel = this.add.rectangle(cx, cy, 980, 700, 0xf6fbf2).setStrokeStyle(3, 0x2b4432);

    const title = this.add.text(cx, cy - 156, `通关 第${this.levelIndex + 1}关  ★${stars}`, {
      color: '#21402d',
      fontSize: '66px',
      fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
    });
    title.setOrigin(0.5, 0.5);

    const body = this.add.text(cx, cy + 34, `${quote.reflection}\n\n“${quote.quote}”\n— ${quote.author}`, {
      color: '#2f3e33',
      fontSize: '38px',
      fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
      wordWrap: { width: 820 },
      align: 'center',
      lineSpacing: 14,
    });
    body.setOrigin(0.5, 0.5);

    const prevEnabled = this.levelIndex > 0;
    const nextEnabled = this.levelIndex < levels.length - 1;

    const prevBtn = this.add
      .rectangle(cx - 220, cy + 250, 268, 82, prevEnabled ? 0xc4d8e7 : 0xa8b4bc)
      .setStrokeStyle(1, 0x2c4432);
    const prevTxt = this.add.text(cx - 220, cy + 250, '上一关', { color: '#1e2f27', fontSize: '44px' }).setOrigin(0.5, 0.5);

    const nextBtn = this.add
      .rectangle(cx + 220, cy + 250, 268, 82, nextEnabled ? 0xbdd9b5 : 0xa8b4bc)
      .setStrokeStyle(1, 0x2c4432);
    const nextTxt = this.add.text(cx + 220, cy + 250, '下一关', { color: '#1e2f27', fontSize: '44px' }).setOrigin(0.5, 0.5);

    this.completionUiObjects.push(dim, panel, title, body, prevBtn, prevTxt, nextBtn, nextTxt);

    if (prevEnabled) {
      prevBtn.setInteractive({ useHandCursor: true });
      prevBtn.on('pointerdown', () => this.loadLevel(this.levelIndex - 1));
    }
    if (nextEnabled) {
      nextBtn.setInteractive({ useHandCursor: true });
      nextBtn.on('pointerdown', () => this.loadLevel(this.levelIndex + 1));
    }
  }

  private clearCompletionOverlay(): void {
    this.completionUiObjects.forEach((obj) => obj.destroy());
    this.completionUiObjects = [];
  }

  private showFailureOverlay(): void {
    this.clearFailureOverlay();
    this.failedNoLeaves = true;

    const cx = BOARD_X + BOARD_SIZE / 2;
    const cy = BOARD_Y + BOARD_SIZE / 2;

    const dim = this.add.rectangle(cx, cy, BOARD_SIZE, BOARD_SIZE, 0x0f1a12, 0.34);
    const panel = this.add.rectangle(cx, cy, 860, 430, 0xfafcf8).setStrokeStyle(3, 0x394d3f);
    const title = this.add.text(cx, cy - 76, '叶片已用完', {
      color: '#2b4234',
      fontSize: '64px',
      fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
    });
    title.setOrigin(0.5, 0.5);

    const body = this.add.text(cx, cy + 2, '尚未完成全部消除', {
      color: '#385244',
      fontSize: '36px',
      fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
    });
    body.setOrigin(0.5, 0.5);

    const retryBtn = this.add.rectangle(cx, cy + 118, 300, 88, 0xc9dbca).setStrokeStyle(2, 0x39503f);
    const retryTxt = this.add.text(cx, cy + 118, '再来一次', {
      color: '#1f3527',
      fontSize: '44px',
      fontFamily: 'Noto Sans SC, PingFang SC, sans-serif',
    });
    retryTxt.setOrigin(0.5, 0.5);

    retryBtn.setInteractive({ useHandCursor: true });
    retryBtn.on('pointerdown', () => this.resetCurrentLevelProgress());

    this.failureUiObjects.push(dim, panel, title, body, retryBtn, retryTxt);
  }

  private clearFailureOverlay(): void {
    this.failureUiObjects.forEach((obj) => obj.destroy());
    this.failureUiObjects = [];
  }

  private renderBoard(): void {
    this.boardGraphics.clear();

    this.boardGraphics.fillStyle(0xffffff, 1);
    this.boardGraphics.fillRect(this.viewOriginX, this.viewOriginY, this.viewWidthCells * this.viewCellSize, this.viewHeightCells * this.viewCellSize);

    for (let y = this.viewMinY; y <= this.viewMaxY; y += 1) {
      for (let x = this.viewMinX; x <= this.viewMaxX; x += 1) {
        const idx = y * this.level.width + x;
        const layer = toDisplayLayer(this.paintGrid[idx]);

        if (layer > 0) {
          this.boardGraphics.fillStyle(layerToHex(layer), 0.84);
          const px = this.viewOriginX + (x - this.viewMinX) * this.viewCellSize;
          const py = this.viewOriginY + (y - this.viewMinY) * this.viewCellSize;
          this.boardGraphics.fillRect(px, py, this.viewCellSize, this.viewCellSize);
        }
      }
    }

    this.boardGraphics.lineStyle(1, 0xbeb8ba, 0.55);
    for (let i = 0; i <= this.viewWidthCells; i += 1) {
      const px = this.viewOriginX + i * this.viewCellSize;
      this.boardGraphics.lineBetween(px, this.viewOriginY, px, this.viewOriginY + this.viewHeightCells * this.viewCellSize);
    }
    for (let i = 0; i <= this.viewHeightCells; i += 1) {
      const py = this.viewOriginY + i * this.viewCellSize;
      this.boardGraphics.lineBetween(this.viewOriginX, py, this.viewOriginX + this.viewWidthCells * this.viewCellSize, py);
    }

    this.boardGraphics.lineStyle(2, 0xa8a3a5, 1);
    this.boardGraphics.strokeRect(
      this.viewOriginX,
      this.viewOriginY,
      this.viewWidthCells * this.viewCellSize,
      this.viewHeightCells * this.viewCellSize,
    );
  }

  private renderCursor(): void {
    this.cursorGraphics.clear();
    if (!this.activePlacement || !this.placementHasBoardPosition) {
      return;
    }

    const valid = this.isPlacementInsideBoard(this.activePlacement);
    const cells = getBrushCells(this.activePlacement.brush, {
      x: this.activePlacement.x,
      y: this.activePlacement.y,
      rotationStep: this.activePlacement.rotationStep,
    });

    this.cursorGraphics.fillStyle(valid ? 0x2f7f57 : 0xd15a5a, 0.34);
    this.cursorGraphics.lineStyle(1, valid ? 0x1f5d3b : 0x872f2f, 1);

    for (const point of cells) {
      if (point.x < this.viewMinX || point.y < this.viewMinY || point.x > this.viewMaxX || point.y > this.viewMaxY) {
        continue;
      }
      const px = this.viewOriginX + (point.x - this.viewMinX) * this.viewCellSize;
      const py = this.viewOriginY + (point.y - this.viewMinY) * this.viewCellSize;
      this.cursorGraphics.fillRect(px, py, this.viewCellSize, this.viewCellSize);
      this.cursorGraphics.strokeRect(px, py, this.viewCellSize, this.viewCellSize);
    }
  }

  private updateStatusBar(): void {
    const result = scoreLevel(this.level, this.paintGrid);
    this.statusText.setText(
      `顶部状态栏：已消除 ${(result.targetCoverage * 100).toFixed(1)}%   剩余层数 ${result.remainingUnits}/${result.totalUnits}`,
    );
  }

  private isInsideBoard(x: number, y: number): boolean {
    return (
      x >= this.viewOriginX &&
      x <= this.viewOriginX + this.viewWidthCells * this.viewCellSize &&
      y >= this.viewOriginY &&
      y <= this.viewOriginY + this.viewHeightCells * this.viewCellSize
    );
  }

  private updateViewProjection(): void {
    // Keep puzzle board visually stable across levels: always render the full grid.
    this.viewMinX = 0;
    this.viewMinY = 0;
    this.viewMaxX = this.level.width - 1;
    this.viewMaxY = this.level.height - 1;
    this.viewWidthCells = this.level.width;
    this.viewHeightCells = this.level.height;

    const cellByWidth = BOARD_SIZE / this.viewWidthCells;
    const cellByHeight = BOARD_SIZE / this.viewHeightCells;
    this.viewCellSize = Math.min(cellByWidth, cellByHeight);
    this.viewOriginX = BOARD_X + (BOARD_SIZE - this.viewWidthCells * this.viewCellSize) / 2;
    this.viewOriginY = BOARD_Y + (BOARD_SIZE - this.viewHeightCells * this.viewCellSize) / 2;
  }

  private drawLeafPreview(leafId: string, centerX: number, centerY: number, color: number): Phaser.GameObjects.Graphics {
    const brush = getBrushById(leafId);
    const g = this.add.graphics();
    const cell = 26;
    const width = brush.maskWidth * cell;
    const height = brush.maskHeight * cell;
    const startX = centerX - width / 2;
    const startY = centerY - height / 2;

    g.fillStyle(color, 0.86);
    g.lineStyle(1, 0x777777, 0.85);

    for (let y = 0; y < brush.maskHeight; y += 1) {
      for (let x = 0; x < brush.maskWidth; x += 1) {
        const idx = y * brush.maskWidth + x;
        if (brush.shapeMask[idx] === 0) {
          continue;
        }
        const px = startX + x * cell;
        const py = startY + y * cell;
        g.fillRect(px, py, cell, cell);
        g.strokeRect(px, py, cell, cell);
      }
    }

    return g;
  }
}
