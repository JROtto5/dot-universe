import * as Phaser from 'phaser'
import Player from './Player'
import { AdvancedEnemy, EnemyType, ENEMY_STATS } from './EnemyTypes'
import { WeaponSystem } from './Weapon'
import { CasinoManager } from './Casino'
import { CasinoUI } from './CasinoUI'
import { PowerUpManager, PowerUpType } from './PowerUps'
import { ComboSystem, StageManager, STAGES } from './StageSystem'
import { SkillTreeManager, SKILLS } from './SkillTree'
import { ShopManager, ShopUI } from './ShopSystem'
import Boss, { BossType, BOSS_CONFIGS } from './Boss'
import { AudioManager } from './AudioManager'
import { SaveManager } from '../supabase/SaveManager'
import { LeaderboardService } from '../supabase/LeaderboardService'
import { FloorManager, FloorConfig } from './FloorSystem'
import { ItemDrop, rollItemDrop, ItemRarity, ITEM_POOL } from './ItemSystem'
import { AchievementManager, GameStats as AchievementStats } from './AchievementSystem'
import { getDailyChallengeManager } from './DailyChallenges'
import { slayerStatsService, RunStats } from '../supabase/SlayerStatsService'
import { dailyChallengeService } from '../supabase/DailyChallengeService'
import { GUEST_USER_ID } from '../guest/guestMode'
// NEW SYSTEMS - Making the game awesome!
import { VisualEffects } from './VisualEffects'
import { FloorThemeRenderer, getThemeForFloor } from './FloorThemes'
import { Minimap } from './Minimap'
import { EnemyAIController, AI_PRESETS, AIBehavior } from './EnemyAI'
import { StatusEffectManager, StatusType, STATUS_CONFIGS } from './StatusEffects'
import { crossGameSynergy } from './CrossGameSynergy'
// INFINITE HORIZONS UPDATE
import { getFloorModifiers, combineModifierEffects, FloorModifier } from './FloorModifiers'
import { weaponMastery } from './WeaponMastery'
import { getCombinedSetEffects, getActiveSetBonuses, getSetProgress, ITEM_SETS } from './ItemSets'
import { endlessMode, EndlessModeManager } from './EndlessMode'
import { challengeModes, ChallengeMode, ChallengeModeConfig, CHALLENGE_MODES } from './ChallengeModes'
// NEXUS UPDATE
import { ArtifactDefinition, ArtifactEffect, ARTIFACT_POOL, rollArtifactDrop } from './ItemSystem'
import { FloorHazardType, HazardConfig, HAZARD_CONFIGS, getHazardsForFloor } from './FloorThemes'
// CONVERGENCE UPDATE
import { prestigeSystem } from './PrestigeSystem'
import { elementalSystem, ELEMENT_CONFIGS, ElementType } from './ElementalSystem'
import { companionSystem, COMPANION_DEFINITIONS, CompanionType } from './CompanionSystem'
import { settingsManager } from './SettingsManager'
import { getSeasonPassManager } from './SeasonalEvents'
// EVOLUTION UPDATE
import { craftingSystem, GEM_DEFINITIONS } from './CraftingSystem'
import { eventSystem, FloorEventConfig, BLESSINGS, CURSED_PAIRS, NPC_CONFIGS, NPCType } from './EventSystem'
import { codexSystem } from './CodexSystem'
import { cosmeticSystem, KillEffectType } from './CosmeticSystem'
import { touchInput, type TouchAction, type TouchBlockState } from './touchInput'

// Class weapon pools: each class has 3 weapons they can switch between
const CLASS_WEAPON_POOLS: Record<string, number[]> = {
  soldier: [0, 1, 2],     // Pistol, SMG, Shotgun
  gunslinger: [1, 0, 6],  // SMG, Pistol, Minigun
  tank: [2, 5, 6],        // Shotgun, Rocket, Minigun
  assassin: [3, 4, 7],    // Sniper, Laser, Plasma
  berserker: [2, 6, 0],   // Shotgun, Minigun, Pistol
  vampire: [0, 4, 7],     // Pistol, Laser, Plasma
}

export default class GameSceneV3 extends Phaser.Scene {
  private player!: Player
  private enemies!: Phaser.GameObjects.Group
  private bosses!: Phaser.GameObjects.Group
  private weaponSystem!: WeaponSystem
  private casinoManager!: CasinoManager
  private casinoUI!: CasinoUI
  private powerUpManager!: PowerUpManager
  private comboSystem!: ComboSystem
  private stageManager!: StageManager
  private floorManager!: FloorManager
  private shopManager!: ShopManager
  private shopUI!: ShopUI
  private audioManager!: AudioManager
  private saveManager!: SaveManager
  private leaderboardService!: LeaderboardService
  private itemDrops!: Phaser.GameObjects.Group
  private achievementManager!: AchievementManager
  private itemsCollectedThisRun = 0
  private legendariesCollectedThisRun = 0
  private startTime = 0

  // NEW AWESOME SYSTEMS
  private visualEffects!: VisualEffects
  private floorThemeRenderer!: FloorThemeRenderer
  private minimap: Minimap | null = null  // Disabled - conflicts with React HUD

  // INFINITE HORIZONS SYSTEMS
  private activeFloorModifiers: FloorModifier[] = []
  private activeModifierEffects: ReturnType<typeof combineModifierEffects> = {}
  private collectedItemIds: string[] = []
  private explosionTimer: Phaser.Time.TimerEvent | null = null
  private isEndlessMode = false
  private activeChallengeMode: ChallengeModeConfig | null = null
  private challengeTimeDisplay: Phaser.GameObjects.Text | null = null
  private modifierBanner: Phaser.GameObjects.Container | null = null
  private challengeTimerEvent: Phaser.Time.TimerEvent | null = null
  private challengeTimeRemaining = 0
  private survivalSpawnTimer: Phaser.Time.TimerEvent | null = null
  private survivalSpawnInterval = 3000
  private bossRushBossIndex = 0
  private bossRushRestTimer: Phaser.Time.TimerEvent | null = null
  private visibilityOverlay: Phaser.GameObjects.Graphics | null = null
  private activeSetEffects: Record<string, any> = {}
  private hasAutoRevive = false

  // NEXUS UPDATE: Tutorial system
  private tutorialStep = 0 // 0 = inactive, 1-7 = steps
  private tutorialElements: Phaser.GameObjects.GameObject[] = []
  private tutorialActive = false
  private tutorialMovementDetected = false
  private tutorialShotFired = false
  private tutorialReloaded = false
  private tutorialKillCount = 0

  // NEXUS UPDATE: Floor hazards
  private activeHazards: Array<{
    sprite: Phaser.GameObjects.Arc
    config: HazardConfig
    x: number
    y: number
    lastDamageTime: number
    isWarning: boolean
    activationTime: number
  }> = []

  // NEXUS UPDATE: Interactable objects
  private healthStations: Array<{ sprite: Phaser.GameObjects.Container; used: boolean; x: number; y: number }> = []
  private ammoCrates: Phaser.GameObjects.Arc[] = []
  private explodingBarrels: Array<{ sprite: Phaser.GameObjects.Arc; x: number; y: number; health: number }> = []

  // NEXUS UPDATE: Artifact passive timer
  private lastArtifactPassiveCheck = 0

  // CONVERGENCE UPDATE: Companion visual + AI
  private companionVisual: Phaser.GameObjects.Arc | null = null
  private companionOrbitAngle = 0
  private companionLastAttackTime = 0
  private companionShieldReady = true
  private companionShieldCooldownEnd = 0
  private companionLastHealTick = 0
  // CONVERGENCE UPDATE: Elemental DOT tracking
  private enemyDOTs: Map<any, { element: ElementType, dps: number, endTime: number, lastTick: number }> = new Map()
  private enemySlows: Map<any, { percent: number, endTime: number }> = new Map()

  // EVOLUTION UPDATE: Kill streaks, floor events, cosmetics
  private killStreakCount = 0
  private killStreakLastTime = 0
  private activeFloorEvent: FloorEventConfig | null = null
  private activeNPCType: NPCType | null = null
  private floorEventElements: Phaser.GameObjects.GameObject[] = []
  private npcElements: Phaser.GameObjects.GameObject[] = []
  private treasureGoblin: Phaser.GameObjects.Arc | null = null
  private treasureGoblinTimer: Phaser.Time.TimerEvent | null = null

  private currentUserId: string | null = null // Signed-in Supabase user; null for guests
  private isGuest = false
  // Who owns the save slots: the signed-in user, or GUEST_USER_ID (localStorage only)
  private saveOwnerId: string | null = null
  private currentPlayerName: string = 'Player'
  private currentSaveSlot: number | null = null

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private wasd!: any

  private enemiesKilled = 0
  private totalEnemies = 0
  private bossSpawned = false
  private stageCompleted = false // FIX: Prevent multiple completions

  private worldWidth = 3000 // Expanded for procedural floors
  private worldHeight = 2000 // Expanded for procedural floors
  private floorGraphics: Phaser.GameObjects.Graphics[] = []
  private shopNPCs: Phaser.GameObjects.Sprite[] = []
  private treasureChests: Phaser.GameObjects.Sprite[] = []

  private casinoZones: any[] = []
  private skillTreeUI: any = null
  private inventoryUI: any = null
  private pauseMenuUI: any[] = []
  private isPaused = false
  private isGameOver = false
  private autoSaveTimer: Phaser.Time.TimerEvent | null = null
  private lastAutoSave = 0
  private skillTreeScrollOffset = 0
  private skillTreeSkillElements: any[] = []
  private enemyLocators: any[] = []

  // ROGUELIKE: Run statistics!
  private runStats = {
    startTime: 0,
    totalKills: 0,
    totalMoney: 0,
    highestCombo: 0,
    stagesCompleted: 0,
    bossesKilled: 0,
    damageDealt: 0,
    damageTaken: 0,
    criticalHits: 0,
    weaponsSwitched: 0,
    floorsWithoutDamage: 0,
    enemiesKilledThisRun: 0,
    goldSpent: 0,
    shopUpgradesBought: 0,
    eliteEnemiesKilled: 0,
    damageTakenThisFloor: 0
  }

  // Persistent UI elements
  private comboDisplay!: Phaser.GameObjects.Container
  private killFeedContainer!: Phaser.GameObjects.Container
  private killFeedMessages: Array<{ text: Phaser.GameObjects.Text; time: number }> = []
  private killFeedBox!: { container: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics }

  // UI Settings system
  private uiSettings: {
    activityBox: { visible: boolean; position: string };
    floorDisplay: { visible: boolean; position: string };
    enemyTracker: { visible: boolean; position: string };
    abilityBar: { visible: boolean; position: string };
  } = {
    activityBox: { visible: true, position: 'middle-left' },
    floorDisplay: { visible: true, position: 'top-center' },
    enemyTracker: { visible: true, position: 'bottom-center' },
    abilityBar: { visible: true, position: 'bottom-center' },
  }
  private uiSettingsMenuUI: any[] = []
  private isUISettingsOpen = false

  constructor() {
    super({ key: 'GameSceneV3' })
  }

  preload() {
    this.load.image('pixel', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==')
  }

  create() {
    // Reset game over state on scene restart
    this.isGameOver = false

    // Tell the React HUD a run is on screen (it stays hidden on the menu)
    this.emitGameEvent('scene', 'game')

    // Load UI settings from localStorage
    this.loadUISettings()

    // ROGUELIKE: Initialize run statistics
    this.runStats = {
      startTime: Date.now(),
      totalKills: 0,
      totalMoney: 0,
      highestCombo: 0,
      stagesCompleted: 0,
      bossesKilled: 0,
      damageDealt: 0,
      damageTaken: 0,
      criticalHits: 0,
      weaponsSwitched: 0,
      floorsWithoutDamage: 0,
      enemiesKilledThisRun: 0,
      goldSpent: 0,
      shopUpgradesBought: 0,
      eliteEnemiesKilled: 0,
      damageTakenThisFloor: 0
    }

    // Initialize systems
    this.stageManager = new StageManager()
    this.floorManager = new FloorManager()
    this.comboSystem = new ComboSystem()
    this.weaponSystem = new WeaponSystem(this)
    this.casinoManager = new CasinoManager(this)
    this.powerUpManager = new PowerUpManager(this)
    this.shopManager = new ShopManager()
    this.audioManager = AudioManager.getInstance()
    this.saveManager = SaveManager.getInstance()
    this.leaderboardService = LeaderboardService.getInstance()
    this.achievementManager = new AchievementManager()
    this.startTime = Date.now()

    // NEW AWESOME SYSTEMS
    this.visualEffects = new VisualEffects(this)
    this.floorThemeRenderer = new FloorThemeRenderer(this)

    // Setup achievement unlock notifications
    this.achievementManager.onUnlock((achievement) => {
      this.showAchievementUnlock(achievement)
    })

    // EVOLUTION UPDATE: Reset event system for new run
    try { eventSystem.resetForNewRun() } catch (e) { /* ignore */ }

    // Start background music (after user interaction)
    this.input.once('pointerdown', () => {
      this.audioManager.enableAudio()
    })

    // Set world bounds
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight)

    // Create background (DotSlayer style!)
    this.createInitialBackground()

    // Create player
    this.player = new Player(this, this.worldWidth / 2, this.worldHeight / 2, this.weaponSystem)

    // Apply class bonuses if selected
    const selectedClass = this.registry.get('selectedClass')
    if (selectedClass) {
      this.applyClassBonuses(selectedClass)
      this.registry.remove('selectedClass')
    }

    // INFINITE HORIZONS: Check for game mode selection
    const gameMode = this.registry.get('gameMode') as string | undefined
    if (gameMode === 'endless') {
      this.isEndlessMode = true
      endlessMode.startRun()
      this.registry.remove('gameMode')
      this.addKillFeedMessage('🌌 ENDLESS MODE — How far can you go?', '#ff0266', 5000)
    } else if (gameMode && gameMode.startsWith('challenge_')) {
      const modeId = gameMode.replace('challenge_', '') as ChallengeMode
      const config = challengeModes.startChallenge(modeId)
      if (config) {
        this.activeChallengeMode = config
        this.addKillFeedMessage(`${config.icon} ${config.name} — ${config.description}`, `#${config.color.toString(16).padStart(6, '0')}`, 6000)
        // Apply challenge mode settings
        if (config.settings.playerHP === 1) {
          this.player.maxHealth = 1
          this.player.health = 1
        }
        if (!config.settings.healingAllowed) {
          this.player.healingBlocked = true
        }
      }
      this.registry.remove('gameMode')
    }

    // CHALLENGE MODE: Start timers and special logic after scene is set up
    if (this.activeChallengeMode) {
      const settings = this.activeChallengeMode.settings

      // Speed Run: countdown timer
      if (settings.timeLimit) {
        this.challengeTimeRemaining = settings.timeLimit
        this.challengeTimerEvent = this.time.addEvent({
          delay: 1000,
          callback: () => {
            this.challengeTimeRemaining -= 1000
            // Dispatch timer update to HUD
            this.emitGameEvent('challengeTimer', {
              timeRemaining: this.challengeTimeRemaining,
              mode: this.activeChallengeMode!.id
            })
            if (this.challengeTimeRemaining <= 0) {
              this.challengeTimerEvent?.remove()
              this.addKillFeedMessage('⏱️ TIME\'S UP!', '#ff0000', 5000)
              // End challenge - pass floors completed as score
              const floorsCompleted = this.floorManager.getCurrentFloorNumber()
              challengeModes.endChallenge(false, floorsCompleted)
              this.gameOver()
            }
          },
          loop: true
        })
      }

      // Survival: continuous enemy spawning (handled in loadFloor override)
      if (settings.enemySpawnContinuous) {
        this.survivalSpawnInterval = 3000
      }

      // Boss Rush: initialize boss index (handled in loadFloor override)
      if (settings.bossesOnly) {
        this.bossRushBossIndex = 0
      }
    }

    // Load cross-game synergy from Dot Clicker
    this.player.loadClickerSynergy()
    if (this.player.clickerSynergyBonus > 0) {
      this.time.delayedCall(2000, () => {
        this.addKillFeedMessage(`🔗 Clicker Synergy: +${Math.round(this.player.clickerSynergyBonus * 100)}% damage!`, '#f39c12', 5000)
      })
    }

    // CONVERGENCE UPDATE: Load prestige bonuses
    this.player.loadPrestigeBonuses()
    const ngTier = prestigeSystem.getNGPlusTier()
    if (ngTier > 0) {
      this.time.delayedCall(2500, () => {
        this.addKillFeedMessage(`⭐ NG+${ngTier} — Enemies are stronger, loot is better!`, '#9b59b6', 5000)
      })
    }
    if (prestigeSystem.getPrestigeLevel() > 0) {
      this.time.delayedCall(3000, () => {
        this.addKillFeedMessage(`🌟 Prestige ${prestigeSystem.getPrestigeLevel()} — Ascension bonuses active!`, '#ffd700', 4000)
      })
    }

    // CONVERGENCE UPDATE: Load companion bonuses and create visual
    this.player.loadCompanionBonuses()
    if (companionSystem.getActiveCompanion()) {
      this.createCompanionVisual()
      const compDef = companionSystem.getActiveCompanionDef()
      if (compDef) {
        this.time.delayedCall(3500, () => {
          this.addKillFeedMessage(`${compDef.icon} ${compDef.name} companion active!`, '#44ff44', 4000)
        })
      }
    }

    // EVOLUTION UPDATE: Load crafting and blessing bonuses
    try {
      this.player.loadCraftingBonuses()
      this.player.loadBlessingBonuses()
    } catch (e) { /* ignore */ }

    // EVOLUTION UPDATE: Listen for boss phase change events
    window.addEventListener('bossPhaseChange', ((e: CustomEvent) => {
      try {
        const { phase, bossName } = e.detail || {}
        this.addKillFeedMessage(`⚡ ${bossName || 'BOSS'} — PHASE ${phase}!`, '#ff4444', 3000)
        if (this.visualEffects) {
          this.visualEffects.shakeScreen('heavy')
        }
        // Red flash
        const flash = this.add.rectangle(
          this.cameras.main.worldView.centerX, this.cameras.main.worldView.centerY,
          this.cameras.main.width, this.cameras.main.height, 0xff0000, 0.3
        ).setScrollFactor(0).setDepth(9999)
        this.tweens.add({ targets: flash, alpha: 0, duration: 500, onComplete: () => flash.destroy() })
      } catch (e) { /* ignore */ }
    }) as EventListener)

    // CONVERGENCE UPDATE: Apply settings
    const screenShake = settingsManager.get('screenShake')
    if (!screenShake) {
      // Will be checked in shake calls
    }

    // Get current user from auth context (passed via registry from React)
    const currentUser = this.registry.get('currentUser')
    if (currentUser) {
      this.currentUserId = currentUser.id
      this.currentPlayerName = currentUser.displayName || 'Player'

      // Set user ID on tracking systems for cloud sync
      getDailyChallengeManager().setUserId(currentUser.id)
      this.achievementManager.setUserId(currentUser.id)
    } else {
      this.currentUserId = null
    }
    this.isGuest = !currentUser && !!this.registry.get('isGuest')
    if (this.isGuest) this.currentPlayerName = 'Guest'
    this.saveOwnerId = this.currentUserId ?? (this.isGuest ? GUEST_USER_ID : null)

    // Check if we're loading a saved game
    const loadSaveData = this.registry.get('loadSaveData')
    if (loadSaveData) {
      this.saveOwnerId = loadSaveData.user_id
      if (loadSaveData.user_id !== GUEST_USER_ID) this.currentUserId = loadSaveData.user_id
      this.currentSaveSlot = loadSaveData.save_slot
      this.saveManager.applySaveData(loadSaveData, this.player, this.shopManager)

      // Set floor manager to the correct floor
      if (loadSaveData.floor_number) {
        this.floorManager.setFloor(loadSaveData.floor_number)
      }

      this.registry.remove('loadSaveData') // Clear the registry
    } else {
      // Apply initial shop bonuses for new game
      this.player.applyShopBonuses(this.shopManager)
    }

    // Casino UI
    this.casinoUI = new CasinoUI(this, this.casinoManager, this.player)

    // Shop UI
    this.shopUI = new ShopUI(this, this.shopManager, this.player)

    // Create enemies group
    this.enemies = this.add.group()

    // CREATIVE EXPANSION: Create bosses group!
    this.bosses = this.add.group()

    // Create item drops group
    this.itemDrops = this.add.group()

    // EVOLUTION UPDATE: Conditionally enable minimap based on settings
    try {
      if (settingsManager.get('showMinimap')) {
        this.minimap = new Minimap(this, { worldWidth: this.worldWidth, worldHeight: this.worldHeight })
        this.minimap.setTrackables(this.player, this.enemies, this.bosses, this.itemDrops)
      }
    } catch (e) {
      // Minimap init failed, continue without it
    }

    // Create persistent UI
    this.createPersistentUI()

    // Spawn initial floor (DotSlayer procedural system!)
    this.loadFloor()

    // NEXUS UPDATE: Start tutorial for new players
    if (typeof window !== 'undefined' && localStorage.getItem('dotslayer_tutorial_complete') !== 'true') {
      this.startTutorial()
    }

    // NEXUS UPDATE: Listen for boss loot explosion events
    if (typeof window !== 'undefined') {
      const lootExplosionHandler = (event: Event) => {
        const customEvent = event as CustomEvent
        this.handleBossLootExplosion(customEvent.detail)
      }
      window.addEventListener('bossLootExplosion', lootExplosionHandler)
      this.events.on('destroy', () => {
        window.removeEventListener('bossLootExplosion', lootExplosionHandler)
      })
    }

    // Camera setup
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1)
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight)
    this.cameras.main.setZoom(1.2)

    // Input setup
    this.setupInput()

    // Collisions
    this.setupCollisions()

    // Listen for player shot events (muzzle flash) - with safety check
    this.events.on('playerShot', (data: { x: number; y: number; angle: number }) => {
      try {
        if (this.visualEffects) this.visualEffects.createMuzzleFlash(data.x, data.y, data.angle)
      } catch (e) {
        // Silently ignore visual effect errors
      }
    })

    // Listen for orbital strike events
    this.events.on('orbitalStrike', (data: { x: number; y: number }) => {
      try {
        this.createOrbitalStrikeEffect(data.x, data.y)
      } catch (e) {
        // Silently ignore effect errors
      }
    })

    // Listen for freeze power-up events
    this.events.on('freezeEnemies', (data: { duration: number }) => {
      this.freezeAllEnemies(data.duration)
    })

    // Listen for nuke power-up events
    this.events.on('nukeActivated', () => {
      this.nukeAllEnemies()
    })

    // ═══════════════════════════════════════════════════════════════
    // LEGENDARY POWER-UP EVENT LISTENERS
    // ═══════════════════════════════════════════════════════════════

    // Meteor Storm - rain fire from the sky!
    this.events.on('meteorStormActivated', (data: { duration: number }) => {
      this.startMeteorStorm(data.duration)
    })

    // Laser Beam - continuous death ray!
    this.events.on('laserBeamActivated', (data: { duration: number }) => {
      this.startLaserBeam(data.duration)
    })

    // Black Hole - pull all enemies to doom!
    this.events.on('blackHoleActivated', (data: { duration: number; x: number; y: number }) => {
      this.createBlackHole(data.duration, data.x, data.y)
    })

    // Chain Lightning - zap between enemies!
    this.events.on('chainLightningActivated', (data: { duration: number }) => {
      this.startChainLightning(data.duration)
    })

    // Shadow Clone - AI-controlled ally!
    this.events.on('shadowCloneActivated', (data: { duration: number; x: number; y: number }) => {
      this.createShadowClone(data.duration, data.x, data.y)
    })

    this.events.on('shadowCloneDeactivated', () => {
      this.destroyShadowClone()
    })

    // Time Stop - freeze everything!
    this.events.on('timeStopActivated', (data: { duration: number }) => {
      this.activateTimeStop(data.duration)
    })

    this.events.on('timeStopDeactivated', () => {
      this.deactivateTimeStop()
    })

    // Listen for boss summon minions events (Mega Boss ability)
    if (typeof window !== 'undefined') {
      const summonHandler = (event: Event) => {
        const customEvent = event as CustomEvent
        const { x, y, count } = customEvent.detail
        this.spawnMinionsAtLocation(x, y, count)
      }
      window.addEventListener('bossSummonMinions', summonHandler)

      // Listen for splitter death events
      const splitterHandler = (event: Event) => {
        const customEvent = event as CustomEvent
        const { x, y, count } = customEvent.detail
        this.spawnSplitEnemies(x, y, count)
      }
      window.addEventListener('splitterDeath', splitterHandler)

      // Listen for necromancer summon events
      const necromancerHandler = (event: Event) => {
        const customEvent = event as CustomEvent
        const { x, y, count } = customEvent.detail
        this.spawnNecromancerMinions(x, y, count)
      }
      window.addEventListener('necromancerSummon', necromancerHandler)

      // Listen for exploder death events
      const exploderHandler = (event: Event) => {
        const customEvent = event as CustomEvent
        const { x, y, damage, radius } = customEvent.detail
        this.handleExploderExplosion(x, y, damage, radius)
      }
      window.addEventListener('exploderDeath', exploderHandler)

      this.events.on('destroy', () => {
        window.removeEventListener('bossSummonMinions', summonHandler)
        window.removeEventListener('splitterDeath', splitterHandler)
        window.removeEventListener('necromancerSummon', necromancerHandler)
        window.removeEventListener('exploderDeath', exploderHandler)
      })
    }

    // Create casino zones
    this.createCasinoZones()

    // UI updates
    this.updateUI()

    // Auto-save every 60 seconds
    this.setupAutoSave()

    // Welcome message - DotSlayer!
    this.addKillFeedMessage('⚡ DOTSLAYER - Systems Online!', '#00d9ff', 5000)
    this.addKillFeedMessage('Hold mouse to auto-fire • Press B for Shop • Press T for Skills', '#88c0d0', 6000)
  }

  private applyClassBonuses(playerClass: any) {
    // Apply health bonus
    if (playerClass.bonusHealth !== 0) {
      const healthMult = 1 + (playerClass.bonusHealth / 100)
      this.player.maxHealth = Math.floor(this.player.maxHealth * healthMult)
      this.player.health = this.player.maxHealth
    }

    // Apply damage bonus
    if (playerClass.bonusDamage !== 0) {
      this.player.classDamageBonus = playerClass.bonusDamage / 100
    }

    // Apply speed bonus via shop bonus system (cleaner integration)
    if (playerClass.bonusSpeed !== 0) {
      // Add to shop speed bonus - this gets properly capped in recalculateSpeed
      this.player.shopSpeedBonus += playerClass.bonusSpeed / 100
    }

    // Apply fire rate bonus (capped in getModifiedFireRate)
    if (playerClass.bonusFireRate !== 0) {
      this.player.classFireRateBonus = playerClass.bonusFireRate / 100
    }

    // Store class for special abilities
    this.player.playerClass = playerClass

    // Set starting weapon based on class
    if (playerClass.startingWeapon > 0) {
      this.player.setCurrentWeapon(Math.min(playerClass.startingWeapon, this.player.weapons.length - 1))
    }

    // Set class weapon pool for weapon switching
    this.player.classWeapons = CLASS_WEAPON_POOLS[playerClass.id] || [this.player.getCurrentWeapon()]

    // Show class message
    const className = playerClass.name || 'Unknown'
    const special = playerClass.special || ''
    this.time.delayedCall(500, () => {
      this.addKillFeedMessage(`${playerClass.icon} Class: ${className}`, `#${playerClass.color.toString(16).padStart(6, '0')}`, 4000)
      this.addKillFeedMessage(`Special: ${special}`, '#f39c12', 5000)
    })
  }

  private abilityHotbarUI: any[] = []
  private enemyTrackerUI: any = null
  private floorDisplayUI: { container: Phaser.GameObjects.Container, floorText: Phaser.GameObjects.Text, subText: Phaser.GameObjects.Text } | null = null

  private createPersistentUI() {
    // Combo display (always visible when combo > 0)
    this.comboDisplay = this.add.container(0, 0).setDepth(5000).setScrollFactor(0)

    const comboBg = this.add.rectangle(0, 0, 200, 80, 0x000000, 0.8)
    const comboIcon = this.add.text(0, -20, '🔥', { fontSize: '32px' }).setOrigin(0.5)
    const comboText = this.add.text(0, 10, '0x COMBO', {
      fontSize: '24px',
      color: '#e74c3c',
      fontStyle: 'bold',
    }).setOrigin(0.5)

    this.comboDisplay.add([comboBg, comboIcon, comboText])
    this.comboDisplay.setVisible(false)

    // Kill feed box (top right, shows messages in a contained box)
    this.createKillFeedBox()

    // PROMINENT FLOOR DISPLAY (top center)
    this.createFloorDisplay()

    // WOW-STYLE ABILITY HOTBAR (bottom center)
    this.createAbilityHotbar()

    // PERSISTENT ENEMY TRACKER (always visible)
    this.createEnemyTracker()

    // Add resize event listener for responsive UI
    this.scale.on('resize', this.handleResize, this)

    // Apply saved UI settings (visibility)
    this.applyUISettings()
  }

  private handleResize() {
    // Reposition ability hotbar
    this.repositionAbilityHotbar()
    // Reposition enemy tracker
    this.repositionEnemyTracker()
    // Reposition floor display
    this.repositionFloorDisplay()
    // Reposition kill feed box
    this.repositionKillFeedBox()
    // Ensure minimap stays visible
    if (this.minimap) {
      this.minimap.setVisible(true)
    }
  }

  // Create prominent floor display at top center
  private createFloorDisplay() {
    const screenWidth = this.scale.width
    const container = this.add.container(screenWidth / 2, 50).setDepth(5000).setScrollFactor(0)

    // Background
    const bg = this.add.graphics()
    bg.fillStyle(0x000000, 0.7)
    bg.fillRoundedRect(-80, -30, 160, 60, 10)
    bg.lineStyle(2, 0x00d9ff, 1)
    bg.strokeRoundedRect(-80, -30, 160, 60, 10)

    // Floor number text
    const floorText = this.add.text(0, -8, 'FLOOR 1', {
      fontSize: '28px',
      color: '#00d9ff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 2
    }).setOrigin(0.5)

    // Sub text (stage info)
    const subText = this.add.text(0, 18, 'Stage 1/5', {
      fontSize: '14px',
      color: '#88c0d0',
    }).setOrigin(0.5)

    container.add([bg, floorText, subText])

    this.floorDisplayUI = { container, floorText, subText }
  }

  private repositionFloorDisplay() {
    if (!this.floorDisplayUI) return
    const screenWidth = this.scale.width
    this.floorDisplayUI.container.setPosition(screenWidth / 2, 50)
  }

  // Update the floor display
  private updateFloorDisplay() {
    if (!this.floorDisplayUI) return

    let currentFloor: number
    let subText: string

    if (this.isEndlessMode) {
      currentFloor = endlessMode.getCurrentFloor()
      subText = `Endless (Best: ${endlessMode.getBestFloor()})`
    } else if (this.activeChallengeMode) {
      currentFloor = this.activeChallengeMode.settings.bossesOnly
        ? this.bossRushBossIndex + 1
        : this.floorManager.getCurrentFloorNumber()
      subText = this.activeChallengeMode.name
    } else {
      currentFloor = this.floorManager.getCurrentFloorNumber()
      const currentStage = this.stageManager.getCurrentStageNumber()
      subText = `Stage ${currentStage % 5 || 5}/5`
    }

    this.floorDisplayUI.floorText.setText(
      this.activeChallengeMode?.settings.bossesOnly
        ? `BOSS ${currentFloor}/15`
        : `FLOOR ${currentFloor}`
    )
    this.floorDisplayUI.subText.setText(subText)

    // Color coding based on floor difficulty
    if (currentFloor >= 20) {
      this.floorDisplayUI.floorText.setColor('#ff0000') // Red for danger
    } else if (currentFloor >= 10) {
      this.floorDisplayUI.floorText.setColor('#f39c12') // Orange for hard
    } else if (currentFloor >= 5) {
      this.floorDisplayUI.floorText.setColor('#ffd700') // Gold for medium
    } else {
      this.floorDisplayUI.floorText.setColor('#00d9ff') // Cyan for easy
    }
  }

  private repositionAbilityHotbar() {
    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const slotSize = 60
    const slotGap = 10
    const totalSlots = 9
    const startX = (screenWidth - (totalSlots * (slotSize + slotGap) - slotGap)) / 2
    const barY = screenHeight - 110 // Moved 10px up

    this.abilityHotbarUI.forEach((slot: any, index: number) => {
      const x = startX + index * (slotSize + slotGap)

      slot.slotBg.setPosition(x, barY)
      slot.slotBorder.setPosition(x, barY)
      slot.keyText.setPosition(x - 22, barY - 22)

      if (slot.icon) {
        slot.icon.setPosition(x, barY)
        slot.cooldownOverlay.setPosition(x, barY)
        slot.cooldownText.setPosition(x, barY)
      }

      if (slot.emptyText) {
        slot.emptyText.setPosition(x, barY)
      }
    })
  }

  private repositionEnemyTracker() {
    if (!this.enemyTrackerUI) return

    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const trackerX = screenWidth / 2
    const trackerY = screenHeight - 210

    this.enemyTrackerUI.bg.setPosition(trackerX, trackerY)
    this.enemyTrackerUI.title.setPosition(trackerX, trackerY - 25)
    this.enemyTrackerUI.distText.setPosition(trackerX, trackerY + 5)
    this.enemyTrackerUI.arrow.setPosition(trackerX, trackerY + 30)
  }

  private updateComboDisplay() {
    const combo = this.comboSystem.getCombo()

    if (combo > 0) {
      this.comboDisplay.setVisible(true)

      // Position in center top - FIX V8: Moved lower to avoid Hub button
      this.comboDisplay.setPosition(
        this.scale.width / 2,
        160
      )

      // Update text
      const comboText = this.comboDisplay.getAt(2) as Phaser.GameObjects.Text
      const multiplier = this.comboSystem.getMultiplier()

      comboText.setText(`${combo}x COMBO\n${multiplier.toFixed(1)}x Rewards`)

      // Pulse effect
      const scale = 1 + Math.sin(this.time.now / 100) * 0.1
      this.comboDisplay.setScale(scale)

      // Color based on combo level
      if (combo >= 50) comboText.setColor('#ff6b00')
      else if (combo >= 30) comboText.setColor('#f39c12')
      else if (combo >= 10) comboText.setColor('#e74c3c')
      else comboText.setColor('#e74c3c')
    } else {
      this.comboDisplay.setVisible(false)
    }
  }

  private createKillFeedBox() {
    const screenHeight = this.scale.height
    const boxWidth = 320
    const boxHeight = 180
    const boxX = 185 // Slightly more left
    const boxY = screenHeight * 0.55 - 50 // A bit higher

    const container = this.add.container(boxX, boxY).setDepth(5000).setScrollFactor(0)

    // Background box
    const bg = this.add.graphics()
    bg.fillStyle(0x000000, 0.75)
    bg.fillRoundedRect(0, 0, boxWidth, boxHeight, 8)
    bg.lineStyle(2, 0x00d9ff, 0.6)
    bg.strokeRoundedRect(0, 0, boxWidth, boxHeight, 8)

    // Title
    const title = this.add.text(boxWidth / 2, 12, '📢 ACTIVITY', {
      fontSize: '12px',
      color: '#00d9ff',
      fontStyle: 'bold',
    }).setOrigin(0.5, 0)

    container.add([bg, title])

    this.killFeedBox = { container, bg }
    this.killFeedContainer = container
  }

  private repositionKillFeedBox() {
    if (!this.killFeedBox) return
    const screenHeight = this.scale.height
    const boxHeight = 180
    const boxX = 185
    const boxY = screenHeight * 0.55 - 50
    this.killFeedBox.container.setPosition(boxX, boxY)
  }

  private addKillFeedMessage(text: string, color: string, duration: number = 3000) {
    if (!this.killFeedBox) return

    const boxWidth = 320
    const maxWidth = boxWidth - 20 // Padding inside box
    const startY = 32 // Below title

    const message = this.add.text(10, startY + this.killFeedMessages.length * 28, text, {
      fontSize: '13px',
      color: color,
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 2,
      wordWrap: { width: maxWidth, useAdvancedWrap: true },
      maxLines: 1,
    }).setOrigin(0, 0)

    // Add to container
    this.killFeedBox.container.add(message)

    // Fade in
    message.setAlpha(0)
    this.tweens.add({
      targets: message,
      alpha: 1,
      duration: 200,
    })

    this.killFeedMessages.push({ text: message, time: this.time.now + duration })

    // Keep only last 5 messages
    while (this.killFeedMessages.length > 5) {
      const oldest = this.killFeedMessages.shift()
      if (oldest) {
        oldest.text.destroy()
      }
    }
  }

  private updateKillFeed() {
    const currentTime = this.time.now
    const startY = 32

    // Remove expired messages
    this.killFeedMessages = this.killFeedMessages.filter(msg => {
      if (currentTime >= msg.time) {
        this.tweens.add({
          targets: msg.text,
          alpha: 0,
          duration: 200,
          onComplete: () => msg.text.destroy(),
        })
        return false
      }
      return true
    })

    // Reposition messages smoothly
    this.killFeedMessages.forEach((msg, index) => {
      this.tweens.add({
        targets: msg.text,
        y: startY + index * 28,
        duration: 150,
        ease: 'Sine.easeOut',
      })
    })
  }

  private createAbilityHotbar() {
    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const slotSize = 60
    const slotGap = 10
    const totalSlots = 9
    const startX = (screenWidth - (totalSlots * (slotSize + slotGap) - slotGap)) / 2
    const barY = screenHeight - 110 // Moved 10px up

    const abilities = [
      { key: '1', name: 'Dash', icon: '💨', check: () => this.player.canDash() },
      { key: '2', name: 'Shield', icon: '🛡️', check: () => this.player.canActivateShield() },
      { key: '3', name: 'Time Slow', icon: '⏰', check: () => this.player.canActivateTimeSlow() },
      { key: '4', name: 'Explosive Rounds', icon: '💥', check: () => this.player.canActivateExplosiveRounds() },
      { key: '5', name: 'Berserk', icon: '😈', check: () => this.player.canActivateBerserk() },
      { key: '6', name: 'Teleport', icon: '✨', check: () => this.player.canActivateTeleport() },
      { key: '7', name: 'Life Drain', icon: '🩸', check: () => this.player.canActivateLifeDrain() },
      { key: '8', name: 'Bullet Time', icon: '⏳', check: () => this.player.canActivateBulletTime() },
      { key: '9', name: 'Orbital Strike', icon: '☄️', check: () => this.player.canActivateOrbitalStrike() },
    ]

    for (let i = 0; i < totalSlots; i++) {
      const x = startX + i * (slotSize + slotGap)
      const ability = abilities[i]

      // Slot background
      const slotBg = this.add.rectangle(x, barY, slotSize, slotSize, 0x000000, 0.7)
        .setScrollFactor(0).setDepth(5000)

      // Slot border
      const slotBorder = this.add.rectangle(x, barY, slotSize, slotSize)
        .setStrokeStyle(3, 0x444444)
        .setScrollFactor(0).setDepth(5001)

      // Key number
      const keyText = this.add.text(x - 22, barY - 22, (i + 1).toString(), {
        fontSize: '14px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(5003)

      if (ability) {
        // Ability icon
        const icon = this.add.text(x, barY, ability.icon, {
          fontSize: '32px',
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5002)

        // Cooldown overlay (hidden initially)
        const cooldownOverlay = this.add.rectangle(x, barY, slotSize, slotSize, 0x000000, 0.7)
          .setScrollFactor(0).setDepth(5002).setVisible(false)

        // Cooldown text (hidden initially)
        const cooldownText = this.add.text(x, barY, '', {
          fontSize: '20px',
          color: '#ffffff',
          fontStyle: 'bold',
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5003).setVisible(false)

        this.abilityHotbarUI.push({
          slotBg,
          slotBorder,
          keyText,
          icon,
          cooldownOverlay,
          cooldownText,
          ability,
        })
      } else {
        // Empty slot
        const emptyText = this.add.text(x, barY, '—', {
          fontSize: '24px',
          color: '#666666',
        }).setOrigin(0.5).setScrollFactor(0).setDepth(5002)

        this.abilityHotbarUI.push({
          slotBg,
          slotBorder,
          keyText,
          emptyText,
        })
      }
    }
  }

  private updateAbilityHotbar() {
    if (!this.uiSettings.abilityBar.visible) return
    const currentTime = this.time.now

    this.abilityHotbarUI.forEach((slot: any) => {
      if (!slot.ability) return

      const canUse = slot.ability.check()

      if (canUse) {
        // Ability ready - highlight border
        slot.slotBorder.setStrokeStyle(3, 0x2ecc71)
        slot.cooldownOverlay.setVisible(false)
        slot.cooldownText.setVisible(false)
      } else {
        // On cooldown - show overlay
        slot.slotBorder.setStrokeStyle(3, 0x444444)
        slot.cooldownOverlay.setVisible(true)
        slot.cooldownText.setVisible(true)

        // Calculate remaining cooldown (approximate)
        // Note: This is a simplified version - actual cooldown tracking would need to be improved
        const cdText = '...'
        slot.cooldownText.setText(cdText)
      }
    })
  }

  private createEnemyTracker() {
    // QOL: Position above ability hotbar at bottom of screen
    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const trackerX = screenWidth / 2
    const trackerY = screenHeight - 210 // Above the hotbar (100) + tracker height (90) + gap (20)

    // Background panel
    const bg = this.add.rectangle(trackerX, trackerY, 280, 90, 0x000000, 0.8)
      .setScrollFactor(0).setDepth(5000)

    // Title
    const title = this.add.text(trackerX, trackerY - 25, '🎯 NEAREST ENEMY', {
      fontSize: '14px',
      color: '#f39c12',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(5001)

    // Distance text
    const distText = this.add.text(trackerX, trackerY + 5, '---', {
      fontSize: '28px',
      color: '#e74c3c',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(5001)

    // Direction arrow
    const arrow = this.add.triangle(trackerX, trackerY + 30, 0, -10, -8, 10, 8, 10, 0xff0000)
      .setScrollFactor(0).setDepth(5001)

    this.enemyTrackerUI = { bg, title, distText, arrow }
  }

  private updateEnemyTracker() {
    if (!this.enemyTrackerUI || !this.uiSettings.enemyTracker.visible) return

    // Find nearest enemy
    let nearest: any = null
    let minDist = Infinity

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
        if (dist < minDist) {
          minDist = dist
          nearest = enemy
        }
      }
    })

    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, boss.x, boss.y)
        if (dist < minDist) {
          minDist = dist
          nearest = boss
        }
      }
    })

    if (nearest) {
      // Update distance
      const distMeters = Math.floor(minDist)
      this.enemyTrackerUI.distText.setText(`${distMeters}m`)

      // Update arrow direction
      const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, nearest.x, nearest.y)
      this.enemyTrackerUI.arrow.setRotation(angle + Math.PI / 2)

      // Color based on distance
      if (distMeters < 200) {
        this.enemyTrackerUI.distText.setColor('#e74c3c') // Red - close
      } else if (distMeters < 500) {
        this.enemyTrackerUI.distText.setColor('#f39c12') // Orange - medium
      } else {
        this.enemyTrackerUI.distText.setColor('#3498db') // Blue - far
      }
    } else {
      // No enemies
      this.enemyTrackerUI.distText.setText('---')
      this.enemyTrackerUI.distText.setColor('#666666')
    }
  }

  private setupInput() {
    this.cursors = this.input.keyboard!.createCursorKeys()
    this.wasd = {
      W: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      R: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      E: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      T: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.T),
      Q: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      F: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      SPACE: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      ONE: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      TWO: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      THREE: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      ESC: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC), // FIX V8: Add ESC key!
      U: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.U), // UI Settings
    }

    // Shooting - FIX V8: Block if casino is open too!
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (touchInput.active) return // touch play fires from the aim stick
      if (pointer.leftButtonDown() && !this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        this.player.shoot(pointer.worldX, pointer.worldY)
      }
    })

    // WEAPON SWITCHING (keys 1-3) - switch between class weapon pool
    this.input.keyboard!.on('keydown-ONE', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        this.player.switchWeapon(0)
        try { this.player.loadCraftingBonuses() } catch (e) { /* ignore */ }
        this.emitGameEvent('weaponSwitch', { slot: 0, weapons: this.player.classWeapons })
      }
    })
    this.input.keyboard!.on('keydown-TWO', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        this.player.switchWeapon(1)
        try { this.player.loadCraftingBonuses() } catch (e) { /* ignore */ }
        this.emitGameEvent('weaponSwitch', { slot: 1, weapons: this.player.classWeapons })
      }
    })
    this.input.keyboard!.on('keydown-THREE', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        this.player.switchWeapon(2)
        try { this.player.loadCraftingBonuses() } catch (e) { /* ignore */ }
        this.emitGameEvent('weaponSwitch', { slot: 2, weapons: this.player.classWeapons })
      }
    })
    this.input.keyboard!.on('keydown-FOUR', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateExplosiveRounds()) {
          this.player.activateExplosiveRounds()
        }
      }
    })
    this.input.keyboard!.on('keydown-FIVE', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateBerserk()) {
          this.player.activateBerserk()
        }
      }
    })
    this.input.keyboard!.on('keydown-SIX', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateTeleport()) {
          const pointer = this.input.activePointer
          const worldX = pointer.worldX
          const worldY = pointer.worldY
          this.player.activateTeleport(worldX, worldY)
        }
      }
    })
    this.input.keyboard!.on('keydown-SEVEN', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateLifeDrain()) {
          this.player.activateLifeDrain()
        }
      }
    })
    this.input.keyboard!.on('keydown-EIGHT', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateBulletTime()) {
          this.player.activateBulletTime()
        }
      }
    })
    this.input.keyboard!.on('keydown-NINE', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateOrbitalStrike()) {
          const pointer = this.input.activePointer
          const worldX = pointer.worldX
          const worldY = pointer.worldY
          this.player.activateOrbitalStrike(worldX, worldY)
        }
      }
    })

    // Reload - FIX V8: Block when UI open!
    this.input.keyboard!.on('keydown-R', () => this.handleReload())

    // Skill tree (T key)
    this.input.keyboard!.on('keydown-T', () => this.handleSkillTreeKey())

    // Shop (B key)
    this.input.keyboard!.on('keydown-B', () => this.handleShopKey())

    // Inventory (I key)
    this.input.keyboard!.on('keydown-I', () => this.handleInventoryKey())

    // U key: UI Settings menu
    this.input.keyboard!.on('keydown-U', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen && !this.isPaused) {
        this.toggleUISettings()
      }
    })

    // ESC key: closes UIs or toggles pause menu
    this.input.keyboard!.on('keydown-ESC', () => this.handleEscape())

    // Abilities - FIX V8: Block when UI open!
    this.input.keyboard!.on('keydown-SPACE', () => this.handleDash())

    // Touch buttons (lib/components/TouchControls.tsx) run the same handlers as the keys
    const onTouchAction = (e: Event) => this.handleTouchAction((e as CustomEvent).detail?.action as TouchAction)
    window.addEventListener('dotTouchAction', onTouchAction)
    this.events.once('shutdown', () => window.removeEventListener('dotTouchAction', onTouchAction))
    this.events.once('destroy', () => window.removeEventListener('dotTouchAction', onTouchAction))
    this.lastTouchBlock = null

    this.input.keyboard!.on('keydown-Q', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateShield()) {
          this.player.activateShield()
        }
      }
    })

    this.input.keyboard!.on('keydown-F', () => {
      if (!this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen) {
        if (this.player.canActivateTimeSlow()) {
          this.player.activateTimeSlow()
        }
      }
    })
  }

  private setupCollisions() {
    // Player bullets hit enemies
    this.physics.add.overlap(
      this.weaponSystem.bullets,
      this.enemies,
      this.bulletHitEnemy as any,
      undefined,
      this
    )

    // CREATIVE EXPANSION: Player bullets hit bosses!
    this.physics.add.overlap(
      this.weaponSystem.bullets,
      this.bosses,
      this.bulletHitBoss as any,
      undefined,
      this
    )

    // Enemy bullets hit player
    this.physics.add.overlap(
      this.player,
      this.weaponSystem.enemyBullets,
      this.enemyBulletHitPlayer as any,
      undefined,
      this
    )

    // Enemies touch player
    this.physics.add.overlap(
      this.player,
      this.enemies,
      this.playerHitEnemy as any,
      undefined,
      this
    )

    // CREATIVE EXPANSION: Bosses touch player!
    this.physics.add.overlap(
      this.player,
      this.bosses,
      this.playerHitBoss as any,
      undefined,
      this
    )

    // Player collects power-ups
    this.physics.add.overlap(
      this.player,
      this.powerUpManager.powerUps,
      this.collectPowerUp as any,
      undefined,
      this
    )

    // Player collects item drops
    this.physics.add.overlap(
      this.player,
      this.itemDrops,
      this.collectItemDrop as any,
      undefined,
      this
    )
  }

  update(time: number, delta: number) {
    if (touchInput.active) this.syncTouchBlock()

    // Stop all game logic when game is over
    if (this.isGameOver) return

    // FIX V8: Block ALL input when any UI is open!
    const uiOpen = this.skillTreeUI || this.shopUI.isShopOpen() || this.casinoUI.isOpen

    // Player movement - only if no UI open
    if (!uiOpen) {
      const keyX = (this.wasd.D.isDown ? 1 : 0) - (this.wasd.A.isDown ? 1 : 0)
      const keyY = (this.wasd.S.isDown ? 1 : 0) - (this.wasd.W.isDown ? 1 : 0)
      if (touchInput.active && keyX === 0 && keyY === 0) {
        this.player.move(touchInput.moveX, touchInput.moveY, true)
      } else {
        this.player.move(keyX, keyY)
      }

      if (touchInput.active) this.updateTouchAim()

      // TESTING: Auto-click (auto shoot at nearest enemy)
      if (this.player && this.player.hasAutoClick()) {
        const nearestEnemy = this.getNearestEnemy()
        if (nearestEnemy) {
          this.player.shoot(nearestEnemy.x, nearestEnemy.y)
        }
      }

      // TESTING: Auto-reload
      if (this.player && this.player.hasAutoReload()) {
        if (this.player.currentAmmo <= 0) {
          this.player.reload()
        }
      }

      // Auto-fire on mouse hold
      if (!touchInput.active && this.input.activePointer.isDown && this.input.activePointer.leftButtonDown()) {
        const prevAmmo = this.player.currentAmmo
        this.player.shoot(this.input.activePointer.worldX, this.input.activePointer.worldY)
        // NEXUS UPDATE: Artifact on-shot trigger (only if we actually fired)
        if (this.player.currentAmmo < prevAmmo) {
          const shotEffect = this.player.onShotFired()
          if (shotEffect) this.executeArtifactEffect(shotEffect, this.player.x, this.player.y)
        }
      }
    }

    // Weapon system
    this.weaponSystem.update(time, delta)

    // Update enemies (pass enemies group for healer behavior)
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        enemy.update(this.player, this.weaponSystem, this.enemies)
      }
    })

    // CREATIVE EXPANSION: Update bosses!
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        boss.update(this.player, delta)
      }
    })

    // Combo system (REDUCED POPUPS: removed "Combo ended!" message)
    this.comboSystem.update(time)

    // Magnet power-up: pull power-ups towards player
    if (this.player.isMagnetActive()) {
      this.powerUpManager.powerUps.children.entries.forEach((powerUp: any) => {
        if (powerUp.active) {
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, powerUp.x, powerUp.y)
          if (dist < 300 && dist > 10) { // Pull range of 300 pixels
            const angle = Phaser.Math.Angle.Between(powerUp.x, powerUp.y, this.player.x, this.player.y)
            const pullSpeed = 400 * (1 - dist / 300) // Faster when closer
            powerUp.x += Math.cos(angle) * pullSpeed * (delta / 1000)
            powerUp.y += Math.sin(angle) * pullSpeed * (delta / 1000)
            // Also move the icon if it exists
            if (powerUp.icon) {
              powerUp.icon.x = powerUp.x
              powerUp.icon.y = powerUp.y
            }
          }
        }
      })
    }

    // Update persistent UI
    this.updateComboDisplay()
    this.updateKillFeed()
    this.updateAbilityHotbar()
    this.updateEnemyTracker()
    this.updateFloorDisplay()

    // Check stage completion
    if (!this.stageCompleted) {
      this.checkStageCompletion()
    }

    // Check casino interaction
    this.checkCasinoInteraction()

    // Update UI
    this.updateUI()

    // Update minimap (with safety check)
    try {
      if (this.minimap) this.minimap.update()
    } catch (e) {
      console.warn('Minimap update error:', e)
    }

    // Update low health vignette effect (with safety check)
    try {
      if (this.visualEffects && this.player) {
        const healthPercent = this.player.health / this.player.maxHealth
        this.visualEffects.updateLowHealthVignette(healthPercent)
      }
    } catch (e) {
      console.warn('Visual effects update error:', e)
    }

    // Update visibility overlay for fog/dark modifiers
    this.updateVisibilityOverlay()

    // ROGUELIKE: Update enemy locators
    this.updateEnemyLocators()
    this.updatePacing(time)

    // NEXUS UPDATE: Check floor hazard collisions
    this.checkHazardCollisions(delta)

    // NEXUS UPDATE: Check interactable proximity
    this.checkInteractableProximity()

    // NEXUS UPDATE: Check artifact passive effects
    if (time - this.lastArtifactPassiveCheck > 500) {
      this.lastArtifactPassiveCheck = time
      const effect = this.player.checkPassiveArtifact()
      if (effect) this.executeArtifactEffect(effect, this.player.x, this.player.y)
    }

    // NEXUS UPDATE: Update tutorial progress
    if (this.tutorialActive) this.updateTutorial()

    // CONVERGENCE UPDATE: Update companion AI
    this.updateCompanion(time, delta)

    // CONVERGENCE UPDATE: Process elemental DOTs and slows
    this.processElementalEffects(time, delta)

    // CONVERGENCE UPDATE: Prestige regen
    this.player.updatePrestigeRegen()
  }

  // ROGUELIKE: Enemy locator for finding last enemies!
  /**
   * Pacing director. Enemies only chase once the player is inside their
   * attack range and spawn at least 400px away, so without this a floor
   * opened with nothing coming at you. Keep a small number of enemies
   * engaged (chasing or walking toward the player); every 1.2s, if fewer
   * than the target are engaged, the nearest idle enemy starts prowling.
   * The target is 1 on floors 1-3, then 2, growing by one every 15 floors
   * up to 5.
   */
  private nextPacingCheck = 0
  private updatePacing(time: number) {
    if (time < this.nextPacingCheck || !this.player || this.player.isDead()) return
    this.nextPacingCheck = time + 1200

    let floor = 1
    try { floor = this.floorManager.getCurrentFloorNumber() || 1 } catch { /* keep 1 */ }
    // One at a time on the first floors while a new player learns the controls
    const target = floor <= 3 ? 1 : Math.min(5, 2 + Math.floor(floor / 15))

    let engaged = 0
    let nearestIdle: any = null
    let nearestIdleDist = Infinity
    this.enemies.children.entries.forEach((enemy: any) => {
      if (!enemy.active) return
      const d = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y)
      // Engaged = already walking in, or inside its own attack range (chasing)
      if (enemy.prowling || d < (enemy.attackRange || 400)) {
        engaged++
      } else if (d < nearestIdleDist) {
        nearestIdle = enemy
        nearestIdleDist = d
      }
    })

    if (engaged < target && nearestIdle) {
      nearestIdle.prowling = true
      // Spend the next check sooner at the start of a floor so contact comes fast
      if (engaged + 1 < target) this.nextPacingCheck = time + 300
    }
  }

  private updateEnemyLocators() {
    // Clear old locators
    this.enemyLocators.forEach(loc => loc.destroy())
    this.enemyLocators = []

    // Only show when 3 or fewer enemies remain
    const enemyCount = this.enemies.countActive(true) + this.bosses.countActive(true)
    if (enemyCount > 3 || enemyCount === 0) return

    const screenWidth = this.scale.width
    const screenHeight = this.scale.height

    // Get all active enemies
    const allEnemies: any[] = []
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) allEnemies.push(enemy)
    })
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) allEnemies.push(boss)
    })

    // Create locator for each enemy
    allEnemies.forEach((enemy, index) => {
      const angle = Phaser.Math.Angle.Between(
        this.player.x, this.player.y,
        enemy.x, enemy.y
      )

      // Position arrow at edge of screen pointing to enemy
      const edgeDist = 100
      const arrowX = this.player.x + Math.cos(angle) * edgeDist
      const arrowY = this.player.y + Math.sin(angle) * edgeDist

      // Create arrow indicator
      const arrow = this.add.triangle(
        arrowX, arrowY,
        0, -15,
        -10, 15,
        10, 15,
        0xff0000
      ).setDepth(4000).setAlpha(0.8)

      arrow.setRotation(angle + Math.PI / 2)

      // Distance text
      const dist = Math.floor(Phaser.Math.Distance.Between(
        this.player.x, this.player.y,
        enemy.x, enemy.y
      ))

      const distText = this.add.text(arrowX, arrowY + 25, `${dist}m`, {
        fontSize: '14px',
        color: '#ff0000',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3
      }).setOrigin(0.5).setDepth(4000)

      this.enemyLocators.push(arrow, distText)
    })
  }

  private startStage() {
    const stage = this.stageManager.getCurrentStage()

    this.enemiesKilled = 0
    this.totalEnemies = stage.enemyCount
    this.bossSpawned = false
    this.stageCompleted = false // FIX: Reset flag

    // Clear existing enemies
    this.enemies.clear(true, true)

    // CREATIVE EXPANSION: Clear existing bosses!
    this.bosses.clear(true, true)

    // Spawn ALL enemies (including boss count)
    this.spawnEnemies(stage.enemyCount, stage.enemyTypes)

    // Update background
    this.createStageBackground()

    this.addKillFeedMessage(`Stage ${this.stageManager.getCurrentStageNumber()}: ${stage.name}`, '#f39c12', 5000)
  }

  // DOTSLAYER: Load procedurally generated floor
  private loadFloor() {
    // CHALLENGE MODE: Boss Rush skips regular floors
    if (this.activeChallengeMode?.settings.bossesOnly) {
      this.loadBossRushFloor()
      return
    }

    // CHALLENGE MODE: Survival uses continuous spawning
    if (this.activeChallengeMode?.settings.enemySpawnContinuous) {
      this.loadSurvivalFloor()
      return
    }

    // ENDLESS MODE: Use endless scaling config
    let floor: FloorConfig
    let floorNum: number
    if (this.isEndlessMode) {
      floor = endlessMode.getFloorConfig()
      floorNum = endlessMode.getCurrentFloor()
    } else {
      floor = this.floorManager.getCurrentFloor()
      floorNum = this.floorManager.getCurrentFloorNumber()
    }

    // Clear everything
    this.enemies.clear(true, true)
    this.bosses.clear(true, true)
    this.itemDrops.clear(true, true)
    this.floorGraphics.forEach(g => g.destroy())
    this.floorGraphics = []
    this.shopNPCs.forEach(npc => npc.destroy())
    this.shopNPCs = []
    this.treasureChests.forEach(chest => chest.destroy())
    this.treasureChests = []

    // NEXUS UPDATE: Clear hazards and interactables
    this.activeHazards.forEach(h => h.sprite.destroy())
    this.activeHazards = []
    this.healthStations.forEach(h => h.sprite.destroy())
    this.healthStations = []
    this.ammoCrates.forEach(c => c.destroy())
    this.ammoCrates = []
    this.explodingBarrels.forEach(b => b.sprite.destroy())
    this.explodingBarrels = []

    // Reset counters
    this.enemiesKilled = 0
    this.bossSpawned = false
    this.stageCompleted = false

    // INFINITE HORIZONS: Apply floor modifiers
    if (this.isEndlessMode) {
      this.activeFloorModifiers = endlessMode.getFloorModifiers()
    } else {
      this.activeFloorModifiers = getFloorModifiers(floorNum)
    }
    this.activeModifierEffects = combineModifierEffects(this.activeFloorModifiers)

    // Pass modifier effects to player for damage/speed/fire rate
    this.player.modifierEffects = this.activeModifierEffects

    // Apply player HP modifier (glass cannon / juggernaut)
    if (this.activeModifierEffects.playerHPMult && this.activeModifierEffects.playerHPMult !== 1) {
      const hpMult = this.activeModifierEffects.playerHPMult
      this.player.maxHealth = Math.floor(this.player.maxHealth * hpMult)
      this.player.health = Math.min(this.player.health, this.player.maxHealth)
    }

    // Apply enemy count modifier
    const enemyCountMult = this.activeModifierEffects.enemyCountMult || 1
    this.totalEnemies = Math.floor(floor.enemyCount * enemyCountMult)

    // Show modifier banner if any active
    if (this.activeFloorModifiers.length > 0) {
      this.showModifierBanner(this.activeFloorModifiers)
      // Dispatch modifiers to HUD
      this.emitGameEvent('floorModifiers', this.activeFloorModifiers.map(m => ({
        name: m.name, icon: m.icon, category: m.category, description: m.description
      })))
    } else {
      this.emitGameEvent('floorModifiers', [])
    }

    // Apply visibility modifier (fog of war / dark floor)
    this.applyVisibilityModifier()

    // Setup explosion timer for explosive floor modifier
    if (this.explosionTimer) {
      this.explosionTimer.remove()
      this.explosionTimer = null
    }
    if (this.activeModifierEffects.explosionInterval) {
      this.explosionTimer = this.time.addEvent({
        delay: this.activeModifierEffects.explosionInterval,
        callback: () => this.triggerRandomExplosion(),
        loop: true
      })
    }

    // Reset floor damage tracking
    this.runStats.damageTakenThisFloor = 0

    // Render floor visually
    this.renderFloorLayout(floor)

    // Spawn enemies in rooms
    this.spawnFloorEnemies(floor)

    // Create special room objects
    this.createRoomObjects(floor)

    // EVOLUTION UPDATE: Tick event system blessings/curses + reload bonuses
    try {
      eventSystem.tickFloor()
      this.player.loadBlessingBonuses()
    } catch (e) { /* ignore */ }

    // EVOLUTION UPDATE: Check for floor events
    try {
      this.activeFloorEvent = eventSystem.shouldTriggerEvent(floorNum)
      this.activeNPCType = this.activeFloorEvent ? eventSystem.shouldSpawnNPC() : null
      if (this.activeFloorEvent) {
        this.triggerFloorEvent(this.activeFloorEvent, floorNum)
      }
      if (this.activeNPCType) {
        this.spawnNPCEncounter(this.activeNPCType, floorNum)
      }
    } catch (e) { /* ignore */ }

    // NEXUS UPDATE: Spawn floor hazards (from floor 5+)
    this.spawnFloorHazards(floorNum)

    // NEXUS UPDATE: Spawn interactable objects
    this.spawnInteractables(floorNum)

    // NEXUS UPDATE: Spawn mini-boss on mini-boss floors
    if (floor.specialModifier === 'mini_boss_floor') {
      this.spawnMiniBoss(floorNum)
    }

    // NEXUS UPDATE: Boss arena hazards on boss floors
    if (floor.specialModifier === 'boss_floor') {
      this.time.delayedCall(2000, () => this.spawnBossArenaHazards(floorNum))
    }

    // NEXUS UPDATE: Progressive hints
    this.showProgressiveHints(floorNum)

    // Apply floor theme (NEW VISUAL VARIETY!) - with safety check
    let theme: any = { name: 'DotSlayer' }
    try {
      if (this.floorThemeRenderer) {
        theme = this.floorThemeRenderer.applyTheme(floorNum, this.worldWidth, this.worldHeight)
      }
    } catch (e) {
      console.warn('Floor theme error:', e)
    }

    // Update minimap floor display - with safety check
    try {
      if (this.minimap) this.minimap.setFloor(floorNum)
    } catch (e) {
      console.warn('Minimap setFloor error:', e)
    }

    // Announce floor with theme name
    const modifier = floor.specialModifier
    let message = `Floor ${floorNum} - ${theme.name}`
    let color = '#00d9ff'

    if (modifier === 'boss_floor') {
      message = `Floor ${floorNum} - BOSS FLOOR!`
      color = '#ff0266'
    } else if (modifier === 'mini_boss_floor') {
      message = `Floor ${floorNum} - Mini-Boss ${theme.name}!`
      color = '#e67e22'
    } else if (modifier === 'elite_floor') {
      message = `Floor ${floorNum} - Elite ${theme.name}`
      color = '#ff6b00'
    } else if (modifier === 'treasure_floor') {
      message = `Floor ${floorNum} - Treasure ${theme.name}!`
      color = '#ffd700'
    }

    this.addKillFeedMessage(message, color, 5000)

    // Show epic floor transition effect - with safety check
    try {
      if (this.visualEffects) this.visualEffects.createFloorTransition(floorNum)
    } catch (e) {
      console.warn('Floor transition effect error:', e)
    }
  }

  // ═══════════════════════════════════════
  // CHALLENGE MODE: Boss Rush
  // ═══════════════════════════════════════
  private loadBossRushFloor() {
    // Clear existing enemies
    this.enemies.clear(true, true)
    this.bosses.clear(true, true)
    this.itemDrops.clear(true, true)

    this.enemiesKilled = 0
    this.bossSpawned = true
    this.stageCompleted = false
    this.totalEnemies = 0 // Only boss matters

    // No floor modifiers in boss rush
    this.activeFloorModifiers = []
    this.activeModifierEffects = {}
    this.player.modifierEffects = {}

    const bossTypes: BossType[] = ['tank', 'speed', 'sniper', 'healer', 'mega']
    const bossIndex = this.bossRushBossIndex

    if (bossIndex >= 15) {
      // All 15 bosses defeated! Challenge complete!
      const record = challengeModes.endChallenge(true)
      this.addKillFeedMessage(`👹 BOSS RUSH COMPLETE! ${record?.details || ''}`, '#2ecc71', 8000)
      this.gameWon()
      return
    }

    // Cycle through boss types
    const bossType = bossTypes[bossIndex % bossTypes.length]
    const bossX = this.worldWidth / 2
    const bossY = this.worldHeight / 2

    const boss = new Boss(this, bossX, bossY, bossType)
    // Scale boss with index
    const healthMultiplier = 1 + (bossIndex * 0.3)
    boss.health *= healthMultiplier
    boss.maxHealth = boss.health
    this.bosses.add(boss)

    this.addKillFeedMessage(`👹 BOSS ${bossIndex + 1}/15 — ${bossType.toUpperCase()}!`, '#ff0266', 5000)

    // Dispatch challenge progress to HUD
    this.emitGameEvent('challengeProgress', {
      mode: 'boss_rush',
      current: bossIndex + 1,
      total: 15,
      label: `Boss ${bossIndex + 1}/15`
    })

    // Re-render background
    this.createInitialBackground()
  }

  // ═══════════════════════════════════════
  // CHALLENGE MODE: Survival
  // ═══════════════════════════════════════
  private loadSurvivalFloor() {
    // Clear existing enemies
    this.enemies.clear(true, true)
    this.bosses.clear(true, true)
    this.itemDrops.clear(true, true)

    this.enemiesKilled = 0
    this.bossSpawned = false
    this.stageCompleted = false
    this.totalEnemies = 999999 // Never "complete" - survive until death

    // No floor modifiers in survival
    this.activeFloorModifiers = []
    this.activeModifierEffects = {}
    this.player.modifierEffects = {}

    // Re-render background
    this.createInitialBackground()

    this.addKillFeedMessage('💀 SURVIVAL — Enemies never stop!', '#9b59b6', 5000)

    // Start continuous enemy spawning
    this.startSurvivalSpawning()
  }

  private startSurvivalSpawning() {
    if (this.survivalSpawnTimer) this.survivalSpawnTimer.remove()

    const allEnemyTypes = [
      EnemyType.GRUNT, EnemyType.SCOUT, EnemyType.TANK, EnemyType.SNIPER,
      EnemyType.BERSERKER, EnemyType.ASSASSIN, EnemyType.BOMBER, EnemyType.HEALER,
      EnemyType.SHIELDER, EnemyType.TELEPORTER
    ]

    this.survivalSpawnTimer = this.time.addEvent({
      delay: this.survivalSpawnInterval,
      callback: () => {
        if (this.isGameOver) return

        // Spawn 2-5 enemies at a time
        const count = Phaser.Math.Between(2, 5)
        for (let i = 0; i < count; i++) {
          const x = Phaser.Math.Between(200, this.worldWidth - 200)
          const y = Phaser.Math.Between(200, this.worldHeight - 200)
          const distToPlayer = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
          if (distToPlayer < 300) continue

          const type = Phaser.Math.RND.pick(allEnemyTypes)
          const enemy = new AdvancedEnemy(this, x, y, type)

          // Scale HP with time survived
          const elapsed = challengeModes.getElapsedTime()
          const timeMult = 1 + (elapsed / 60000) * 0.5 // +50% HP per minute
          enemy.health *= timeMult
          enemy.maxHealth = enemy.health

          this.enemies.add(enemy)
        }

        // Speed up spawning over time (min 500ms)
        this.survivalSpawnInterval = Math.max(500, this.survivalSpawnInterval - 50)

        // Dispatch survival stats to HUD
        this.emitGameEvent('challengeProgress', {
          mode: 'survival',
          kills: challengeModes.getCurrentKills(),
          elapsed: challengeModes.getElapsedTime(),
          label: `${challengeModes.getCurrentKills()} kills`
        })
      },
      loop: true
    })
  }

  // ═══════════════════════════════════════
  // VISIBILITY MODIFIER (Fog of War / Dark Floor)
  // ═══════════════════════════════════════
  private applyVisibilityModifier() {
    // Remove existing overlay
    if (this.visibilityOverlay) {
      this.visibilityOverlay.destroy()
      this.visibilityOverlay = null
    }

    const radius = this.activeModifierEffects.visibilityRadius
    if (!radius) return

    // Create a dark overlay with a circular hole around the player
    this.visibilityOverlay = this.add.graphics().setDepth(4500)

    // Update it every frame in the update loop
  }

  private updateVisibilityOverlay() {
    if (!this.visibilityOverlay || !this.activeModifierEffects.visibilityRadius) return

    const radius = this.activeModifierEffects.visibilityRadius
    this.visibilityOverlay.clear()

    // Dark overlay covering the entire screen
    this.visibilityOverlay.fillStyle(0x000000, 0.85)
    this.visibilityOverlay.fillRect(
      this.cameras.main.scrollX - 100,
      this.cameras.main.scrollY - 100,
      this.cameras.main.width + 200,
      this.cameras.main.height + 200
    )

    // Cut a circular hole around the player
    this.visibilityOverlay.fillStyle(0x000000, 0)
    // Use blend mode to cut hole - approximate with gradient circles
    const steps = 10
    for (let i = steps; i >= 0; i--) {
      const r = radius * (i / steps)
      const alpha = i === 0 ? 0 : (1 - i / steps) * 0.85
      this.visibilityOverlay.fillStyle(0x000000, alpha)
      this.visibilityOverlay.fillCircle(this.player.x, this.player.y, r)
    }
    // Clear center completely
    this.visibilityOverlay.fillStyle(0x0a1929, 1)
    this.visibilityOverlay.fillCircle(this.player.x, this.player.y, radius * 0.4)

    // If enemies glow, make them visible through fog
    if (this.activeModifierEffects.enemiesGlow) {
      this.enemies.children.entries.forEach((enemy: any) => {
        if (enemy.active && !enemy.glowApplied) {
          enemy.setTint(0x00ff00)
          enemy.glowApplied = true
        }
      })
    }
  }

  private renderFloorLayout(floor: FloorConfig) {
    // Floor layout is generated but NOT rendered visually
    // Rooms exist for enemy spawning logic but players see open space
    // Clean, simple gameplay without visual clutter!
  }

  private spawnFloorEnemies(floor: FloorConfig) {
    const { enemyTypes, enemyCount, difficultyMultiplier } = floor

    // Get modifier effects for enemy scaling
    const hpMult = this.activeModifierEffects.enemyHPMult || 1
    const damageMult = this.activeModifierEffects.enemyDamageMult || 1
    const speedMult = this.activeModifierEffects.enemySpeedMult || 1

    // Endless mode HP/damage scaling
    let endlessHPMult = 1
    let endlessDamageMult = 1
    if (this.isEndlessMode) {
      endlessHPMult = endlessMode.getHPMultiplier()
      endlessDamageMult = endlessMode.getDamageMultiplier()
    }

    // CONVERGENCE UPDATE: NG+ difficulty scaling
    const ngMods = prestigeSystem.getNGPlusModifiers()
    const ngHPMult = ngMods.enemyHpMult
    const ngDamageMult = ngMods.enemyDmgMult

    // Challenge mode gold/XP multipliers are applied in handleEnemyDeath

    // Spawn enemies in open world (simple and reliable!)
    for (let i = 0; i < enemyCount; i++) {
      const x = Phaser.Math.Between(200, this.worldWidth - 200)
      const y = Phaser.Math.Between(200, this.worldHeight - 200)

      // Don't spawn too close to player
      const distToPlayer = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
      if (distToPlayer < 400) {
        i--
        continue
      }

      // Pick random enemy type from floor's allowed types
      const type = Phaser.Math.RND.pick(enemyTypes)
      const enemy = new AdvancedEnemy(this, x, y, type)

      // Apply difficulty multiplier based on floor
      if (difficultyMultiplier > 1) {
        enemy.health *= difficultyMultiplier
        enemy.maxHealth = enemy.health
      }

      // Apply modifier effects to enemy stats (includes NG+ scaling)
      if (hpMult !== 1 || endlessHPMult !== 1 || ngHPMult !== 1) {
        enemy.health *= hpMult * endlessHPMult * ngHPMult
        enemy.maxHealth = enemy.health
      }
      if (damageMult !== 1 || endlessDamageMult !== 1 || ngDamageMult !== 1) {
        enemy.damage = (enemy.damage || 10) * damageMult * endlessDamageMult * ngDamageMult
      }
      if (speedMult !== 1) {
        enemy.speed = (enemy.speed || 100) * speedMult
      }

      // EVOLUTION UPDATE: Record enemy encounter in codex
      try {
        const stats = ENEMY_STATS[type]
        if (stats) {
          const currentFloor = this.isEndlessMode ? endlessMode.getCurrentFloor() : this.floorManager.getCurrentFloorNumber()
          codexSystem.recordEnemyEncounter(type, type, currentFloor, {
            hp: stats.health, speed: stats.speed, damage: stats.damage || 10, color: stats.color, size: stats.size || 24,
          })
        }
      } catch (e) { /* ignore */ }

      this.enemies.add(enemy)
    }
  }

  private createRoomObjects(floor: FloorConfig) {
    // Spawn shop NPCs in random locations (1 per 20 floors)
    if (floor.floorNumber % 20 === 0 || floor.floorNumber === 5) {
      const shopX = Phaser.Math.Between(400, this.worldWidth - 400)
      const shopY = Phaser.Math.Between(400, this.worldHeight - 400)
      this.createShopNPC(shopX, shopY)
    }

    // Spawn legendary treasure items (1 per 15 floors)
    if (floor.floorNumber % 15 === 0 || floor.specialModifier === 'treasure_floor') {
      const treasureX = Phaser.Math.Between(400, this.worldWidth - 400)
      const treasureY = Phaser.Math.Between(400, this.worldHeight - 400)
      this.createTreasureChest(treasureX, treasureY)
    }

    // Spawn boss on boss floors
    if (floor.specialModifier === 'boss_floor') {
      const bossX = Phaser.Math.Between(600, this.worldWidth - 600)
      const bossY = Phaser.Math.Between(600, this.worldHeight - 600)
      this.spawnFloorBoss(bossX, bossY, floor.floorNumber)
    }
  }

  private createShopNPC(x: number, y: number) {
    // Create a glowing shop NPC (green circle with $ sign)
    const npc = this.add.circle(x, y, 30, 0x2ecc71)
    const dollarSign = this.add.text(x, y, '$', {
      fontSize: '48px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 4
    }).setOrigin(0.5)

    // Pulsing animation
    this.tweens.add({
      targets: [npc, dollarSign],
      scale: { from: 1, to: 1.2 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    })

    // Interaction
    npc.setInteractive({ useHandCursor: true })
    npc.on('pointerdown', () => {
      this.shopUI.toggle()
    })

    this.shopNPCs.push(npc as any)
  }

  private createTreasureChest(x: number, y: number) {
    // Just spawn legendary items directly - no interaction needed!
    const legendaryItems = ITEM_POOL.filter(item => item.rarity === ItemRarity.LEGENDARY)
    const item = Phaser.Math.RND.pick(legendaryItems)

    if (item) {
      const itemDrop = new ItemDrop(this, x, y, item)
      this.itemDrops.add(itemDrop)

      // Show treasure message
      this.addKillFeedMessage('✨ LEGENDARY TREASURE! ✨', '#ffd700', 4000)
    }
  }

  private spawnFloorBoss(x: number, y: number, floorNumber: number) {
    // Determine boss type based on floor
    let bossType: BossType
    if (floorNumber >= 80) {
      bossType = 'mega'
    } else if (floorNumber >= 60) {
      bossType = 'healer'
    } else if (floorNumber >= 40) {
      bossType = 'sniper'
    } else if (floorNumber >= 20) {
      bossType = 'speed'
    } else {
      bossType = 'tank'
    }

    const boss = new Boss(this, x, y, bossType)

    // Scale boss health with floor number
    const healthMultiplier = 1 + (floorNumber * 0.15)
    boss.health *= healthMultiplier
    boss.maxHealth = boss.health

    this.bosses.add(boss)
    this.bossSpawned = true

    // EVOLUTION UPDATE: Boss intro sequence
    try {
      this.showBossIntro(BOSS_CONFIGS[bossType])
    } catch (e) { /* ignore */ }

    this.addKillFeedMessage(`💀 FLOOR ${floorNumber} BOSS! 💀`, '#ff0266', 5000)
  }

  private createFloorBackground(floorNumber: number) {
    // Change background hue based on floor depth
    const bgGraphics = this.add.graphics()

    // Deep space gradient - gets darker as you descend
    const darkness = Math.min(0.5, floorNumber / 200)
    const baseColor = Phaser.Display.Color.ValueToColor(0x0a1929)
    const darkenedColor = Phaser.Display.Color.GetColor(
      Math.floor(baseColor.red * (1 - darkness)),
      Math.floor(baseColor.green * (1 - darkness)),
      Math.floor(baseColor.blue * (1 - darkness))
    )

    bgGraphics.fillStyle(darkenedColor, 1)
    bgGraphics.fillRect(0, 0, this.worldWidth, this.worldHeight)
    bgGraphics.setDepth(-100)
  }

  private spawnEnemies(count: number, types: EnemyType[]) {
    // Get difficulty multiplier for health scaling
    const floor = this.floorManager.getCurrentFloor()
    const difficultyMult = floor.difficultyMultiplier

    for (let i = 0; i < count; i++) {
      const x = Phaser.Math.Between(200, this.worldWidth - 200)
      const y = Phaser.Math.Between(200, this.worldHeight - 200)

      // Don't spawn too close to player
      const distToPlayer = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
      if (distToPlayer < 400) {
        i--
        continue
      }

      // Pick random enemy type from allowed types
      const type = Phaser.Math.RND.pick(types)
      const enemy = new AdvancedEnemy(this, x, y, type)

      // IMPORTANT: Apply floor-based health scaling!
      if (difficultyMult > 1) {
        enemy.health = Math.floor(enemy.health * difficultyMult)
        enemy.maxHealth = Math.floor(enemy.maxHealth * difficultyMult)
      }

      this.enemies.add(enemy)
    }
  }

  // CREATIVE EXPANSION: New epic boss system!
  private spawnBoss() {
    const stageNum = this.stageManager.getCurrentStageNumber()

    // Spawn bosses every 5 stages (5, 10, 15, 20, etc.)
    if (stageNum % 5 !== 0) return

    if (this.bossSpawned) return
    this.bossSpawned = true

    // Spawn boss far from player
    let bossX, bossY
    do {
      bossX = Phaser.Math.Between(400, this.worldWidth - 400)
      bossY = Phaser.Math.Between(400, this.worldHeight - 400)
    } while (Phaser.Math.Distance.Between(bossX, bossY, this.player.x, this.player.y) < 800)

    // Choose boss type based on stage
    let bossType: BossType
    if (stageNum >= 20) {
      bossType = 'mega' // Crime Lord at stage 20+
    } else if (stageNum >= 15) {
      bossType = 'healer' // Plague Doctor at stage 15
    } else if (stageNum >= 10) {
      bossType = 'sniper' // Death Archer at stage 10
    } else if (stageNum === 5) {
      const types: BossType[] = ['tank', 'speed']
      bossType = Phaser.Math.RND.pick(types)
    } else {
      bossType = 'tank'
    }

    const boss = new Boss(this, bossX, bossY, bossType)
    this.bosses.add(boss)

    this.addKillFeedMessage(`💀 ${BOSS_CONFIGS[bossType].icon} BOSS WAVE! 💀`, '#ff0000', 5000)
  }

  // Mega Boss ability: Spawn minions at location
  private spawnMinionsAtLocation(x: number, y: number, count: number) {
    const minionTypes = [EnemyType.GRUNT, EnemyType.SCOUT, EnemyType.BERSERKER]

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const distance = 100 + Math.random() * 50
      const minionX = x + Math.cos(angle) * distance
      const minionY = y + Math.sin(angle) * distance

      // Clamp to world bounds
      const clampedX = Phaser.Math.Clamp(minionX, 50, this.worldWidth - 50)
      const clampedY = Phaser.Math.Clamp(minionY, 50, this.worldHeight - 50)

      const type = Phaser.Math.RND.pick(minionTypes)
      const minion = new AdvancedEnemy(this, clampedX, clampedY, type)
      this.enemies.add(minion)
      this.totalEnemies++

      // Spawn animation
      minion.setAlpha(0)
      minion.setScale(0.5)
      this.tweens.add({
        targets: minion,
        alpha: 1,
        scale: 1,
        duration: 300,
        ease: 'Back.easeOut'
      })
    }

    this.addKillFeedMessage(`👑 CRIME LORD summons ${count} minions!`, '#ff6600', 3000)
  }

  // Splitter enemy: Spawn smaller enemies on death
  private spawnSplitEnemies(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const distance = 40 + Math.random() * 20
      const splitX = x + Math.cos(angle) * distance
      const splitY = y + Math.sin(angle) * distance

      // Clamp to world bounds
      const clampedX = Phaser.Math.Clamp(splitX, 50, this.worldWidth - 50)
      const clampedY = Phaser.Math.Clamp(splitY, 50, this.worldHeight - 50)

      // Spawn smaller SWARM type enemies
      const splitEnemy = new AdvancedEnemy(this, clampedX, clampedY, EnemyType.SWARM)
      this.enemies.add(splitEnemy)
      this.totalEnemies++

      // Spawn animation - burst outward
      splitEnemy.setAlpha(0.5)
      splitEnemy.setScale(0.3)
      this.tweens.add({
        targets: splitEnemy,
        alpha: 1,
        scale: 1,
        x: clampedX + Math.cos(angle) * 30,
        y: clampedY + Math.sin(angle) * 30,
        duration: 200,
        ease: 'Back.easeOut'
      })
    }
  }

  // Necromancer: Spawn undead minions
  private spawnNecromancerMinions(x: number, y: number, count: number) {
    const minionTypes = [EnemyType.SWARM, EnemyType.GHOST]
    const floor = this.floorManager.getCurrentFloor()
    const difficultyMult = floor.difficultyMultiplier

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5
      const distance = 60 + Math.random() * 40
      const minionX = Phaser.Math.Clamp(x + Math.cos(angle) * distance, 50, this.worldWidth - 50)
      const minionY = Phaser.Math.Clamp(y + Math.sin(angle) * distance, 50, this.worldHeight - 50)

      const type = Phaser.Math.RND.pick(minionTypes)
      const minion = new AdvancedEnemy(this, minionX, minionY, type)

      // Apply floor scaling
      if (difficultyMult > 1) {
        minion.health = Math.floor(minion.health * difficultyMult * 0.5) // Minions are weaker
        minion.maxHealth = minion.health
      }

      this.enemies.add(minion)
      this.totalEnemies++

      // Spooky rise from ground animation
      minion.setAlpha(0)
      minion.setY(minionY + 30)
      this.tweens.add({
        targets: minion,
        alpha: 1,
        y: minionY,
        duration: 400,
        ease: 'Power2'
      })
    }
  }

  // Exploder: Deal area damage when dying
  private handleExploderExplosion(x: number, y: number, damage: number, radius: number) {
    // Check if player is in blast radius
    const distToPlayer = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
    if (distToPlayer < radius) {
      // Damage falls off with distance
      const damageMultiplier = 1 - (distToPlayer / radius)
      const actualDamage = Math.floor(damage * damageMultiplier)
      this.player.takeDamage(actualDamage)
      this.runStats.damageTakenThisFloor += actualDamage // Track damage for daily challenge

      // Show damage to player
      this.addKillFeedMessage(`💥 Explosion hit you for ${actualDamage} damage!`, '#ff4500', 2000)

      if (this.player.isDead()) {
        this.gameOver()
      }
    }

    // Screen shake for explosion
    try {
      if (this.visualEffects) {
        this.visualEffects.shakeScreen('medium')
      }
    } catch (e) {}
  }

  private hitCounter = 0 // Track hits to reduce visual spam

  private bulletHitEnemy(bullet: any, enemy: any) {
    const damage = this.player.getCurrentWeaponDamage()
    // Actual crit calculation (15% base chance + shop bonus)
    const critChance = 0.15 + this.player.shopCritBonus
    const isCrit = Math.random() < critChance
    const finalDamage = isCrit ? Math.floor(damage * 2) : damage

    // Track damage dealt for stats and daily challenges
    this.runStats.damageDealt += finalDamage
    if (isCrit) {
      this.runStats.criticalHits++
    }
    const dailyChallengeManager = getDailyChallengeManager()
    dailyChallengeManager.updateProgress('damage', finalDamage)

    this.hitCounter++

    // REDUCED VISUAL SPAM: Only show damage numbers for crits, kills, or every 8th hit
    const shouldShowDamage = isCrit || this.hitCounter % 8 === 0 || enemy.health <= finalDamage

    try {
      if (this.visualEffects) {
        // Always show small hit spark, but fewer particles
        this.visualEffects.createHitSparks(enemy.x, enemy.y, isCrit ? 0xff6600 : 0xffff00, isCrit ? 8 : 3)

        // Only show damage number when appropriate
        if (shouldShowDamage) {
          this.visualEffects.showDamageNumber(enemy.x, enemy.y, finalDamage, isCrit)
        }

        // Blood splatter only on crits
        if (isCrit) {
          this.visualEffects.createBloodSplatter(enemy.x, enemy.y, 0.5)
        }
      }
    } catch (e) {
      // Silently ignore visual effect errors
    }

    bullet.destroy()

    // CONVERGENCE UPDATE: Apply elemental effects on hit
    const weaponElement = this.player.getCurrentWeaponElement()
    if (weaponElement && enemy.active) {
      this.applyElementalEffect(enemy, weaponElement)
    }

    // CONVERGENCE UPDATE: Void element bonus damage (% of max HP)
    let voidBonusDamage = 0
    if (weaponElement?.hpPercent && enemy.maxHealth) {
      voidBonusDamage = Math.floor(enemy.maxHealth * weaponElement.hpPercent)
    }

    const killed = enemy.takeDamage(finalDamage + voidBonusDamage)

    if (killed) {
      this.enemiesKilled++

      // VAMPIRE CLASS: Heal on kill
      this.player.onKillEnemy()

      // CONVERGENCE UPDATE: Track elemental kills
      if (weaponElement) {
        const elemType = elementalSystem.getWeaponElement(this.player.getCurrentWeaponName())
        if (elemType) elementalSystem.recordElementalKill(elemType)
      }

      // CONVERGENCE UPDATE: Companion XP on kill
      const companionLevelUp = companionSystem.addXP(1)
      if (companionLevelUp?.leveled) {
        this.audioManager.playSound('companionLevelUp')
        this.addKillFeedMessage(`🐾 Companion Level ${companionLevelUp.newLevel}!`, '#44ff44', 3000)
      }

      // CONVERGENCE UPDATE: Season pass points for kills (every 10 kills)
      if (this.runStats.totalKills % 10 === 0) {
        getSeasonPassManager().addPoints(10, 'kills')
      }

      // NEXUS UPDATE: Artifact on-kill trigger
      const artifactEffect = this.player.onEnemyKilledArtifact()
      if (artifactEffect) this.executeArtifactEffect(artifactEffect, enemy.x, enemy.y)

      // NEXUS UPDATE: Tutorial kill tracking
      if (this.tutorialActive) this.tutorialKillCount++

      // Play kill sound
      this.audioManager.playSound('kill')

      // ROGUELIKE: Track run stats
      this.runStats.totalKills++
      this.runStats.enemiesKilledThisRun++

      // INFINITE HORIZONS: Track weapon mastery kills
      try {
        const wpnName = this.player.getCurrentWeaponName()
        if (wpnName) weaponMastery.recordKill(wpnName)
      } catch (e) { /* ignore */ }

      // INFINITE HORIZONS: Track challenge mode kills
      if (this.activeChallengeMode) challengeModes.recordKill(false)
      if (this.isEndlessMode) endlessMode.recordKills(1)

      // Update daily challenge progress for kills
      const dailyChallengeManager = getDailyChallengeManager()
      dailyChallengeManager.updateProgress('kills', 1)

      // Combo system
      const combo = this.comboSystem.addKill(this.time.now)

      // ROGUELIKE: Track highest combo
      if (combo.combo > this.runStats.highestCombo) {
        this.runStats.highestCombo = combo.combo
        // Update daily challenge progress for combo
        dailyChallengeManager.updateProgress('combo', 0) // Will be handled by current combo value check
      }

      // Check if current combo meets challenge targets (update with current value)
      dailyChallengeManager.updateProgress('combo', combo.combo)

      // Calculate rewards with combo multiplier
      const money = Math.floor(enemy.getMoneyDrop() * combo.multiplier)
      const xp = Math.floor(enemy.getXPDrop() * combo.multiplier)

      this.player.addMoney(money)
      this.player.addXP(xp)

      // ROGUELIKE: Track money earned
      this.runStats.totalMoney += money

      // Update daily challenge progress for gold
      dailyChallengeManager.updateProgress('gold', money)

      // REDUCED POPUPS: Only show kill messages for combo milestones or every 10 kills
      const shouldShowKillMessage = (combo.combo % 5 === 0 && combo.combo >= 5) || this.enemiesKilled % 10 === 0
      if (shouldShowKillMessage) {
        const killColor = combo.combo > 10 ? '#ff6b00' : combo.combo > 5 ? '#f39c12' : '#2ecc71'
        this.addKillFeedMessage(`+$${money} +${xp}XP (${combo.combo}x)`, killColor, 3000)
      }

      // New record?
      if (combo.isNewRecord && combo.combo >= 10) { // Only show for combo 10+
        this.addKillFeedMessage(`🔥 NEW RECORD: ${combo.combo}! 🔥`, '#ff6b00', 4000)
      }

      // Drop power-up chance
      this.powerUpManager.tryDropPowerUp(enemy.x, enemy.y)

      // CONVERGENCE UPDATE: Drop elemental core chance
      this.tryDropElementalCore(enemy.x, enemy.y, enemy.isBoss?.() || false)

      // EVOLUTION UPDATE: Drop crafting materials
      try {
        const currentFloor = this.isEndlessMode ? endlessMode.getCurrentFloor() : this.floorManager.getCurrentFloorNumber()
        const floorTheme = getThemeForFloor(currentFloor)?.name || 'arena'
        const materialDrop = craftingSystem.rollMaterialDrop(currentFloor, floorTheme, enemy.isBoss?.() || false)
        if (materialDrop) {
          if (materialDrop.type === 'shard' && materialDrop.element) {
            craftingSystem.addShards(materialDrop.element, 1)
            if (this.runStats.totalKills % 5 === 0) { // Show every 5th drop to reduce spam
              this.addKillFeedMessage(`+1 ${materialDrop.element} shard`, '#88c0d0', 1500)
            }
          } else if (materialDrop.type === 'essence' && materialDrop.rarity) {
            craftingSystem.addEssence(materialDrop.rarity, 1)
          } else if (materialDrop.type === 'gem' && materialDrop.gemId) {
            craftingSystem.addGem(materialDrop.gemId)
            const gemDef = GEM_DEFINITIONS.find(g => g.id === materialDrop.gemId)
            if (gemDef) this.addKillFeedMessage(`💎 ${gemDef.name} gem found!`, '#00d9ff', 3000)
          }
        }
      } catch (e) { /* ignore */ }

      // EVOLUTION UPDATE: Codex tracking
      try {
        const enemyType = enemy.enemyType || 'unknown'
        codexSystem.recordEnemyKill(enemyType, this.player.getCurrentWeaponName())
      } catch (e) { /* ignore */ }

      // EVOLUTION UPDATE: Bounty tracking
      try {
        const enemyType = enemy.enemyType || 'unknown'
        const bountyResult = eventSystem.updateBountyProgress(enemyType)
        if (bountyResult?.completed) {
          const b = bountyResult.bounty
          this.player.addMoney(b.goldReward)
          this.addKillFeedMessage(`🎯 BOUNTY COMPLETE! +$${b.goldReward}`, '#ffd700', 5000)
          this.audioManager.playSound('upgrade')
        }
      } catch (e) { /* ignore */ }

      // EVOLUTION UPDATE: Kill streak tracking
      try {
        const now = Date.now()
        if (now - this.killStreakLastTime < 3000) {
          this.killStreakCount++
        } else {
          this.killStreakCount = 1
        }
        this.killStreakLastTime = now
        this.showKillStreakAnnouncement(this.killStreakCount)
      } catch (e) { /* ignore */ }

      // CONVERGENCE UPDATE: Check companion unlock from boss
      if (enemy.isBoss?.()) {
        const bossFloor = this.floorManager.getCurrentFloorNumber()
        const companionDrop = companionSystem.shouldDropCompanion(bossFloor)
        if (companionDrop) {
          companionSystem.unlockCompanion(companionDrop)
          const def = COMPANION_DEFINITIONS[companionDrop]
          this.addKillFeedMessage(`${def.icon} NEW COMPANION: ${def.name}!`, '#44ff44', 6000)
          this.audioManager.playSound('companionLevelUp')
        }
        // Season pass points for boss kills
        getSeasonPassManager().addPoints(25, 'boss_kill')
      }

      // Drop item chance (DotSlayer loot system!)
      // Check noDrops modifier
      if (!this.activeModifierEffects.noDrops) {
        const currentFloor = this.isEndlessMode ? endlessMode.getCurrentFloor() : this.floorManager.getCurrentFloorNumber()
        let dropChance = this.isEndlessMode
          ? Math.min(0.85, 0.3 + currentFloor * 0.005)
          : this.floorManager.getCurrentFloor().itemDropChance
        // Apply item drop multiplier from modifiers
        if (this.activeModifierEffects.itemDropMult) {
          dropChance *= this.activeModifierEffects.itemDropMult
        }
        // Apply set bonus item drop multiplier
        if (this.activeSetEffects.itemDropMult) {
          dropChance *= this.activeSetEffects.itemDropMult
        }
        const item = rollItemDrop(currentFloor, dropChance)
        if (item) {
          const itemDrop = new ItemDrop(this, enemy.x, enemy.y, item)
          this.itemDrops.add(itemDrop)
        }
      }

      // ENHANCED DEATH EFFECTS - using new visual effects system! (with safety checks)
      try {
        if (this.visualEffects) {
          const enemyType = enemy.enemyType as EnemyType
          const enemyColor = (enemyType && ENEMY_STATS[enemyType]?.color) || 0xff0000

          // EVOLUTION UPDATE: Use cosmetic kill effect if equipped
          try {
            const killEffect = cosmeticSystem.getActiveKillEffect()
            if (killEffect.effectType !== 'explosion') {
              this.visualEffects.createKillEffect(enemy.x, enemy.y, killEffect.effectType, killEffect.color, enemy.isBoss() ? 1.5 : 1)
            } else {
              this.visualEffects.createDeathExplosion(enemy.x, enemy.y, enemyColor, enemy.isBoss() ? 1.5 : 1)
            }
          } catch (e) {
            this.visualEffects.createDeathExplosion(enemy.x, enemy.y, enemyColor, enemy.isBoss() ? 1.5 : 1)
          }

          this.visualEffects.showMoneyGain(enemy.x, enemy.y - 20, money)
          this.visualEffects.showXPGain(enemy.x + 30, enemy.y - 20, xp)

          // EVOLUTION UPDATE: Damage-scaled screen shake and hit-stop on kills
          try {
            this.visualEffects.shakeScreenScaled(damage, false)
            if (damage > 200) {
              this.visualEffects.hitStop(40)
            }
          } catch (e) { /* ignore */ }

          // Check combo milestones
          this.visualEffects.showComboMilestone(combo.combo)

          // Screen shake on kill
          if (combo.combo >= 10) {
            this.visualEffects.shakeScreen('light')
          }
        }
      } catch (e) {
        // Silently ignore visual effect errors
      }

      // Legacy effects (keeping for backwards compatibility)
      this.createExplosion(enemy.x, enemy.y, enemy.isBoss())
      this.createKillParticles(enemy.x, enemy.y, enemy.isBoss())

      enemy.destroy()
    }
  }

  // FIX V6: Kill particle effects!
  private createKillParticles(x: number, y: number, isBig: boolean) {
    const count = isBig ? 40 : 20
    const colors = [0xff0000, 0xff6b00, 0xffff00, 0xff00ff]

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = Phaser.Math.Between(100, isBig ? 300 : 200)
      const color = Phaser.Math.RND.pick(colors)

      const particle = this.add.circle(x, y, isBig ? 8 : 4, color)

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0,
        duration: isBig ? 1000 : 600,
        ease: 'Cubic.easeOut',
        onComplete: () => particle.destroy()
      })
    }
  }

  private enemyBulletHitPlayer(player: any, bullet: any) {
    bullet.destroy()
    const damage = 10
    player.takeDamage(damage)
    this.runStats.damageTakenThisFloor += damage // Track damage for daily challenge

    if (player.isDead()) {
      this.gameOver()
    }
  }

  private playerHitEnemy(player: any, enemy: any) {
    // Each touching enemy deals contact damage at most once per 500ms.
    // (This used to check `time.now % 500 < 50`, which fired on every frame
    // inside that 50ms window: about 3 hits per half second at 60fps and 7
    // at 144Hz, so contact damage depended on the monitor's refresh rate.)
    const now = this.time.now
    if (now - (enemy.lastContactHitAt || 0) >= 500) {
      enemy.lastContactHitAt = now
      const damage = enemy.getDamage()
      player.takeDamage(damage)
      this.runStats.damageTakenThisFloor += damage // Track damage for daily challenge

      if (player.isDead()) {
        this.gameOver()
      }
    }
  }

  // CREATIVE EXPANSION: Boss collision handlers!
  private bulletHitBoss(bullet: any, boss: any) {
    const damage = this.player.getCurrentWeaponDamage()
    const isCrit = damage > 100 // Boss crits are special

    // Track damage dealt for stats and daily challenges
    this.runStats.damageDealt += damage
    if (isCrit) {
      this.runStats.criticalHits++
    }
    const dailyChallengeManager = getDailyChallengeManager()
    dailyChallengeManager.updateProgress('damage', damage)

    // EPIC hit feedback for bosses (with safety checks)
    try {
      if (this.visualEffects) {
        const bossType = boss.getBossType() as BossType
        this.visualEffects.createHitSparks(boss.x, boss.y, (bossType && BOSS_CONFIGS[bossType]?.color) || 0xff00ff, 12)
        this.visualEffects.showDamageNumber(boss.x, boss.y, damage, isCrit)
        this.visualEffects.createBloodSplatter(boss.x, boss.y, 1)
      }
    } catch (e) {
      // Silently ignore visual effect errors
    }

    bullet.destroy()

    const killed = boss.takeDamage(damage)

    if (killed) {
      // Boss defeated! Count as enemy kill
      this.enemiesKilled++

      // ROGUELIKE: Track boss kills
      this.runStats.totalKills++
      this.runStats.bossesKilled++

      // INFINITE HORIZONS: Track weapon mastery kills (boss counts!)
      try {
        const wpnName = this.player.getCurrentWeaponName()
        if (wpnName) weaponMastery.recordKill(wpnName)
      } catch (e) { /* ignore */ }

      // INFINITE HORIZONS: Track challenge mode kills
      if (this.activeChallengeMode) challengeModes.recordKill(true)
      if (this.isEndlessMode) endlessMode.recordKills(1)

      // Update daily challenge progress for kills and bosses
      const dailyChallengeManager = getDailyChallengeManager()
      dailyChallengeManager.updateProgress('kills', 1)
      dailyChallengeManager.updateProgress('boss', 1)

      const combo = this.comboSystem.addKill(this.time.now)

      // ROGUELIKE: Track highest combo
      if (combo.combo > this.runStats.highestCombo) {
        this.runStats.highestCombo = combo.combo
      }

      // Update daily challenge progress for combo
      dailyChallengeManager.updateProgress('combo', combo.combo)

      // EPIC rewards with combo multiplier
      const money = Math.floor(boss.getMoneyDrop() * combo.multiplier)
      const xp = Math.floor(boss.getXPDrop() * combo.multiplier)

      this.player.addMoney(money)
      this.player.addXP(xp)

      // ROGUELIKE: Track money earned
      this.runStats.totalMoney += money

      // Update daily challenge progress for gold
      dailyChallengeManager.updateProgress('gold', money)

      // Add skill point for boss kill!
      this.player.skillPoints++
      this.audioManager.playSound('levelUp')

      // EPIC boss death effects! (with safety checks)
      try {
        if (this.visualEffects) {
          const bossDeathType = boss.getBossType() as BossType
          const bossColor = (bossDeathType && BOSS_CONFIGS[bossDeathType]?.color) || 0xff00ff
          this.visualEffects.createBossDeathExplosion(boss.x, boss.y, bossColor)
          this.visualEffects.showMoneyGain(boss.x, boss.y - 40, money)
          this.visualEffects.showXPGain(boss.x + 50, boss.y - 40, xp)
        }
      } catch (e) {
        // Silently ignore visual effect errors
      }

      // INFINITE HORIZONS: Track boss kills for challenge mode
      if (this.activeChallengeMode) {
        challengeModes.recordKill(true)
      }

      // Epic kill feed message
      this.addKillFeedMessage(`💀 BOSS DEFEATED! 💀`, '#ff0000', 5000)
      this.addKillFeedMessage(`+$${money} +${xp}XP +1 SKILL POINT`, '#ffd700', 5000)

      // Boss Rush: advance to next boss after brief rest
      if (this.activeChallengeMode?.settings.bossesOnly) {
        this.bossRushBossIndex++
        // Heal between bosses (25%)
        if (this.activeChallengeMode.settings.healBetweenWaves) {
          const healPct = this.activeChallengeMode.settings.healBetweenWaves / 100
          this.player.health = Math.min(
            this.player.maxHealth,
            this.player.health + Math.floor(this.player.maxHealth * healPct)
          )
          this.addKillFeedMessage(`💗 Healed ${this.activeChallengeMode.settings.healBetweenWaves}%!`, '#2ecc71', 3000)
        }
        this.bossRushRestTimer = this.time.delayedCall(3000, () => {
          this.loadBossRushFloor()
        })
      }

      // Ping boss death location on minimap (with safety check)
      try {
        if (this.minimap) this.minimap.ping(boss.x, boss.y, 'BOSS DOWN!')
      } catch (e) {
        // Silently ignore minimap errors
      }

      // The boss death explosion already handles camera shake

      // Check if stage complete (boss was last enemy)
      this.checkStageCompletion()
    }
  }

  private playerHitBoss(player: any, boss: any) {
    // Bosses hit HARD - at most once per 500ms, same frame-rate-independent
    // throttle as playerHitEnemy
    const now = this.time.now
    if (now - (boss.lastContactHitAt || 0) >= 500) {
      boss.lastContactHitAt = now
      const damage = boss.getDamage()
      player.takeDamage(damage)
      this.runStats.damageTakenThisFloor += damage // Track damage for daily challenge

      if (player.isDead()) {
        this.gameOver()
      }
    }
  }

  private collectPowerUp(player: any, powerUp: any) {
    powerUp.collect(player)
  }

  private collectItemDrop(player: any, itemDrop: any) {
    const item = itemDrop.getItem()

    // Check noHealthPickups modifier - skip health items
    if (this.activeModifierEffects.noHealthPickups) {
      if (item.id.startsWith('health_')) return
    }

    // Play collect sound
    this.audioManager.playSound('upgrade')

    // Track item collection
    this.itemsCollectedThisRun++
    if (item.rarity === ItemRarity.LEGENDARY) {
      this.legendariesCollectedThisRun++

      // Enhanced particles for legendary drops!
      this.createLegendaryParticles(itemDrop.x, itemDrop.y)
    }

    // EVOLUTION UPDATE: Track item in codex
    try {
      const currentFloor = this.isEndlessMode ? endlessMode.getCurrentFloor() : this.floorManager.getCurrentFloorNumber()
      codexSystem.recordItemDiscovery(item.id, item.name, item.rarity, currentFloor, item.description, item.color)
    } catch (e) { /* ignore */ }

    // Collect the item (applies effect and shows message)
    itemDrop.collect(player)

    // Track collected item IDs for set bonuses
    if (item.id && !this.collectedItemIds.includes(item.id)) {
      this.collectedItemIds.push(item.id)
    }

    // Recalculate set bonuses
    this.activeSetEffects = getCombinedSetEffects(this.collectedItemIds)
    this.player.activeSetEffects = this.activeSetEffects

    // Check for auto-revive unlock
    if (this.activeSetEffects.autoRevive) {
      this.hasAutoRevive = true
    }

    // Apply max HP set bonus
    if (this.activeSetEffects.maxHPMult && this.activeSetEffects.maxHPMult > 1) {
      const baseHP = this.player.maxHealth
      const newHP = Math.floor(baseHP * this.activeSetEffects.maxHPMult)
      if (newHP > this.player.maxHealth) {
        this.player.maxHealth = newHP
        this.player.health = Math.min(this.player.health + (newHP - baseHP), newHP)
      }
    }

    // Dispatch set progress to HUD
    const setProgress = getActiveSetBonuses(this.collectedItemIds)
    if (setProgress.length > 0) {
      this.emitGameEvent('setProgress', setProgress.map(s => ({
        name: s.set.name,
        icon: s.set.icon,
        pieces: s.piecesOwned,
        total: s.set.itemIds.length,
        bonuses: s.activeBonuses.map(b => b.description)
      })))
    }

    // Check achievements after collecting
    this.checkAchievementsProgress()
  }

  private createLegendaryParticles(x: number, y: number) {
    // Epic particle burst for legendary items!
    const colors = [0xffd700, 0xff0266, 0x00d9ff, 0xff6b00, 0x00ff00]

    // Big explosion
    for (let i = 0; i < 50; i++) {
      const angle = (Math.PI * 2 * i) / 50
      const speed = 200 + Math.random() * 100
      const color = Phaser.Math.RND.pick(colors)

      const particle = this.add.circle(x, y, 8, color)
      particle.setBlendMode(Phaser.BlendModes.ADD)

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0,
        duration: 1500,
        ease: 'Cubic.easeOut',
        onComplete: () => particle.destroy()
      })
    }

    // Shockwave ring
    const ring = this.add.circle(x, y, 10, 0xffd700, 0)
    ring.setStrokeStyle(4, 0xffd700, 1)
    ring.setBlendMode(Phaser.BlendModes.ADD)

    this.tweens.add({
      targets: ring,
      radius: 150,
      alpha: 0,
      duration: 1000,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy()
    })

    // Star particles
    for (let i = 0; i < 20; i++) {
      const starText = this.add.text(x, y, '✨', {
        fontSize: '24px'
      })

      const angle = Math.random() * Math.PI * 2
      const distance = 100 + Math.random() * 100

      this.tweens.add({
        targets: starText,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance - 50,
        alpha: 0,
        duration: 2000,
        ease: 'Cubic.easeOut',
        onComplete: () => starText.destroy()
      })
    }
  }

  // TESTING: Helper for auto-click
  private getNearestEnemy(): any {
    let nearest = null
    let minDist = Infinity

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
        if (dist < minDist) {
          minDist = dist
          nearest = enemy
        }
      }
    })

    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, boss.x, boss.y)
        if (dist < minDist) {
          minDist = dist
          nearest = boss
        }
      }
    })

    return nearest
  }

  private checkStageCompletion() {
    // Survival mode never "completes" — play until death
    if (this.activeChallengeMode?.settings.enemySpawnContinuous) return
    // Boss Rush handles progression via boss death handler
    if (this.activeChallengeMode?.settings.bossesOnly) return

    // Check floor completion
    if (this.enemiesKilled >= this.totalEnemies && this.bosses.children.size === 0) {
      this.completeFloor()
    }
  }

  private completeFloor() {
    if (this.stageCompleted) return // Prevent multiple calls
    this.stageCompleted = true

    const floorNum = this.floorManager.getCurrentFloorNumber()

    // ROGUELIKE: Track floors completed
    this.runStats.stagesCompleted = floorNum

    // Track floors without damage for daily challenges
    if (this.runStats.damageTakenThisFloor === 0) {
      this.runStats.floorsWithoutDamage++
      const dailyChallengeManager = getDailyChallengeManager()
      dailyChallengeManager.updateProgress('no_damage', 1)
    }
    this.runStats.damageTakenThisFloor = 0 // Reset for next floor

    // Update daily challenge progress for floors
    const dailyChallengeManager = getDailyChallengeManager()
    dailyChallengeManager.updateProgress('floors', 1)

    // Floor completion rewards (scaled by floor)
    let moneyReward = 100 + (floorNum * 50)
    let xpReward = 50 + (floorNum * 25)

    // Apply goldOnClear modifier (e.g., Barren: 5x gold on clear)
    if (this.activeModifierEffects.goldOnClear) {
      moneyReward = Math.floor(moneyReward * this.activeModifierEffects.goldOnClear)
    }

    // Apply challenge mode multipliers to floor rewards
    if (this.activeChallengeMode) {
      moneyReward = Math.floor(moneyReward * this.activeChallengeMode.settings.goldMult)
      xpReward = Math.floor(xpReward * this.activeChallengeMode.settings.xpMult)
    }

    this.player.addMoney(moneyReward)
    this.player.addXP(xpReward)

    // ROGUELIKE: Track money earned
    this.runStats.totalMoney += moneyReward

    // Update daily challenge progress for gold
    dailyChallengeManager.updateProgress('gold', moneyReward)

    this.addKillFeedMessage(`Floor ${floorNum} Complete! +$${moneyReward} +${xpReward}XP`, '#2ecc71', 6000)

    // EVOLUTION UPDATE: Floor clear celebration
    try {
      this.showFloorClearCelebration(floorNum)
      codexSystem.forceSave() // Batch save bestiary/item data
    } catch (e) { /* ignore */ }

    // Check for achievements
    this.checkAchievementsProgress()

    // Save progress for cross-game synergy with Dot Clicker
    try {
      const currentProgress = JSON.parse(localStorage.getItem('dotslayer_progress') || '{"floorsCleared":0,"highestFloor":0}')
      currentProgress.floorsCleared = floorNum
      currentProgress.highestFloor = Math.max(currentProgress.highestFloor || 0, floorNum)
      currentProgress.lastPlayed = Date.now()
      localStorage.setItem('dotslayer_progress', JSON.stringify(currentProgress))
    } catch (e) {
      console.warn('Failed to save cross-game progress:', e)
    }

    // Auto-save on floor completion (important checkpoint!)
    this.performAutoSave()

    // Speed Run: check if target floor count reached
    if (this.activeChallengeMode?.id === 'speed_run' && this.activeChallengeMode.settings.floorCount) {
      if (floorNum >= this.activeChallengeMode.settings.floorCount) {
        // Speed run complete!
        if (this.challengeTimerEvent) this.challengeTimerEvent.remove()
        const record = challengeModes.endChallenge(true, floorNum)
        this.addKillFeedMessage(`⏱️ SPEED RUN COMPLETE! ${record?.details || ''}`, '#2ecc71', 8000)
        this.gameWon()
        return
      }
    }

    // Check if more floors
    if (this.isEndlessMode) {
      // Endless mode: always advance
      const newFloor = endlessMode.nextFloor()
      const milestones = endlessMode.checkMilestones()
      for (const milestone of milestones) {
        this.player.addMoney(milestone.goldReward)
        this.player.addXP(milestone.xpReward)
        this.addKillFeedMessage(`${milestone.icon} MILESTONE: ${milestone.name}! ${milestone.reward}`, '#ffd700', 6000)
      }
      this.time.delayedCall(3000, () => {
        this.loadFloor()
        this.showFloorIntro()
      })
    } else if (this.floorManager.nextFloor()) {
      // Next floor
      this.time.delayedCall(3000, () => {
        this.loadFloor()
        this.showFloorIntro()
      })
    } else {
      // GAME WON! Beat all 150 floors! Unlock endless mode
      endlessMode.unlock()
      this.gameWon()
    }
  }

  private showFloorIntro() {
    const floorNum = this.floorManager.getCurrentFloorNumber()
    const floor = this.floorManager.getCurrentFloor()

    let message = `FLOOR ${floorNum}`
    let subtitle = `${floor.enemyCount} enemies`

    if (floor.specialModifier === 'boss_floor') {
      subtitle = 'BOSS FLOOR - Prepare yourself!'
      // Play boss music!
      this.playBossMusic()
    } else if (floor.specialModifier === 'elite_floor') {
      subtitle = 'Elite enemies ahead...'
    } else if (floor.specialModifier === 'treasure_floor') {
      subtitle = 'Treasure awaits!'
    }

    this.showBigPopup(message, '#00d9ff')
    this.time.delayedCall(1000, () => {
      this.addKillFeedMessage(subtitle, '#88c0d0', 4000)
    })
  }

  private playBossMusic() {
    // Switch to dramatic boss music
    this.audioManager.playBossMusic()
  }

  // ═══════════════════════════════════════
  // INFINITE HORIZONS: Floor Modifier UI
  // ═══════════════════════════════════════
  private showModifierBanner(modifiers: FloorModifier[]) {
    // Remove previous banner
    if (this.modifierBanner) {
      this.modifierBanner.destroy()
      this.modifierBanner = null
    }

    const cam = this.cameras.main
    const bannerY = 120

    this.modifierBanner = this.add.container(cam.scrollX + cam.width / 2, cam.scrollY + bannerY)
      .setDepth(5000).setScrollFactor(0)

    // Background
    const totalWidth = modifiers.length * 200 + 20
    const bg = this.add.rectangle(0, 0, totalWidth, 40, 0x000000, 0.7)
    bg.setStrokeStyle(2, 0x00d9ff, 0.5)
    this.modifierBanner.add(bg)

    modifiers.forEach((mod, i) => {
      const xOffset = (i - (modifiers.length - 1) / 2) * 200
      const text = this.add.text(xOffset, 0, `${mod.icon} ${mod.name}`, {
        fontSize: '14px',
        fontStyle: 'bold',
        color: `#${mod.color.toString(16).padStart(6, '0')}`,
        stroke: '#000000',
        strokeThickness: 3
      }).setOrigin(0.5)
      this.modifierBanner!.add(text)
    })

    // Fade out after 4 seconds
    this.tweens.add({
      targets: this.modifierBanner,
      alpha: 0,
      delay: 4000,
      duration: 1000,
      onComplete: () => {
        if (this.modifierBanner) {
          this.modifierBanner.destroy()
          this.modifierBanner = null
        }
      }
    })
  }

  private triggerRandomExplosion() {
    if (!this.player || !this.player.active) return
    const damage = this.activeModifierEffects.explosionDamage || 30

    // Random position near player
    const range = 300
    const x = this.player.x + Phaser.Math.Between(-range, range)
    const y = this.player.y + Phaser.Math.Between(-range, range)

    // Warning indicator
    const warning = this.add.circle(x, y, 40, 0xff0000, 0.3).setDepth(3000)
    this.tweens.add({
      targets: warning,
      scale: 1.5,
      alpha: 0.6,
      duration: 800,
      yoyo: true,
      onComplete: () => {
        warning.destroy()
        // Explosion
        try {
          this.visualEffects.createDeathExplosion(x, y, 0xff6600, 2)
        } catch (e) { /* ignore */ }

        // Damage player if close
        const dist = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
        if (dist < 80) {
          this.player.takeDamage(damage)
          this.runStats.damageTaken += damage
        }

        // Damage enemies nearby too
        this.enemies.children.entries.forEach((enemy: any) => {
          if (enemy.active) {
            const d = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
            if (d < 80) {
              enemy.health -= damage
              if (enemy.health <= 0) this.handleEnemyDeath(enemy)
            }
          }
        })
      }
    })
  }

  private checkAchievementsProgress() {
    const stats: AchievementStats = {
      floorsCompleted: this.floorManager.getCurrentFloorNumber(),
      totalKills: this.runStats.totalKills,
      totalMoney: this.runStats.totalMoney,
      highestCombo: this.runStats.highestCombo,
      itemsCollected: this.itemsCollectedThisRun,
      legendariesCollected: this.legendariesCollectedThisRun,
      bossesKilled: this.runStats.bossesKilled,
      deathCount: 0, // TODO: Track deaths
      totalPlayTime: Math.floor((Date.now() - this.startTime) / 1000),
      // New stats with defaults
      damageDealt: this.runStats.damageDealt || 0,
      criticalHits: this.runStats.criticalHits || 0,
      weaponsSwitched: this.runStats.weaponsSwitched || 0,
      floorsWithoutDamage: this.runStats.floorsWithoutDamage || 0,
      enemiesKilledThisRun: this.runStats.enemiesKilledThisRun || this.runStats.totalKills,
      goldSpent: this.runStats.goldSpent || 0,
      shopUpgradesBought: this.runStats.shopUpgradesBought || 0,
      eliteEnemiesKilled: this.runStats.eliteEnemiesKilled || 0,
    }

    this.achievementManager.checkAchievements(stats)

    // EVOLUTION UPDATE: Check cosmetic unlocks
    try {
      const bestiaryCompletion = codexSystem.getBestiaryCompletion()
      const itemCompletion = codexSystem.getItemCodexCompletion()
      const lifetimeStats = codexSystem.getLifetimeStats()
      const newCosmetics = cosmeticSystem.checkAllUnlocks({
        totalKills: lifetimeStats.totalKills + this.runStats.totalKills,
        prestigeLevel: prestigeSystem.getPrestigeLevel(),
        highestFloor: Math.max(lifetimeStats.highestFloorEver, this.floorManager.getCurrentFloorNumber()),
        maxMasteryRank: weaponMastery.getHighestRank(),
        codexItemPercent: itemCompletion.percent,
        codexBestiaryPercent: bestiaryCompletion.percent,
        bossKills: this.runStats.bossesKilled + (lifetimeStats.totalKills > 0 ? Math.floor(lifetimeStats.totalKills / 100) : 0),
        companionLevel: companionSystem.getActiveCompanionLevel(),
        victoryCount: lifetimeStats.totalVictories,
      })
      for (const name of newCosmetics) {
        this.addKillFeedMessage(`🎨 UNLOCKED: ${name}!`, '#ffd700', 5000)
        this.audioManager.playSound('upgrade')
      }
    } catch (e) { /* ignore */ }
  }

  private showAchievementUnlock(achievement: any) {
    // Play achievement sound
    this.audioManager.playSound('upgrade')

    // Create achievement popup
    const centerX = this.cameras.main.worldView.centerX
    const centerY = this.cameras.main.worldView.centerY

    const container = this.add.container(centerX, centerY - 200).setScrollFactor(0).setDepth(10000)

    // Background
    const bg = this.add.rectangle(0, 0, 500, 150, 0x1a2332, 0.95)
    bg.setStrokeStyle(4, achievement.color, 1)

    // Icon
    const icon = this.add.text(-180, 0, achievement.icon, {
      fontSize: '64px'
    }).setOrigin(0.5)

    // Title
    const title = this.add.text(-20, -30, 'ACHIEVEMENT UNLOCKED!', {
      fontSize: '20px',
      color: `#${achievement.color.toString(16).padStart(6, '0')}`,
      fontStyle: 'bold'
    }).setOrigin(0, 0.5)

    // Achievement name
    const name = this.add.text(-20, 0, achievement.name, {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold'
    }).setOrigin(0, 0.5)

    // Description
    const desc = this.add.text(-20, 30, achievement.description, {
      fontSize: '16px',
      color: '#88c0d0'
    }).setOrigin(0, 0.5)

    // Tier badge
    const tierText = achievement.tier.toUpperCase()
    const tierBadge = this.add.text(200, -50, tierText, {
      fontSize: '14px',
      color: `#${achievement.color.toString(16).padStart(6, '0')}`,
      fontStyle: 'bold',
      backgroundColor: '#000000',
      padding: { x: 10, y: 5 }
    }).setOrigin(0.5)

    container.add([bg, icon, title, name, desc, tierBadge])

    // Slide in animation
    container.setY(centerY - 400)
    container.setAlpha(0)

    this.tweens.add({
      targets: container,
      y: centerY - 200,
      alpha: 1,
      duration: 500,
      ease: 'Back.easeOut'
    })

    // Particle burst
    for (let i = 0; i < 30; i++) {
      const angle = (Math.PI * 2 * i) / 30
      const particle = this.add.circle(
        centerX,
        centerY - 200,
        6,
        achievement.color
      ).setScrollFactor(0).setDepth(9999).setBlendMode(Phaser.BlendModes.ADD)

      this.tweens.add({
        targets: particle,
        x: centerX + Math.cos(angle) * 150,
        y: centerY - 200 + Math.sin(angle) * 150,
        alpha: 0,
        duration: 1500,
        ease: 'Cubic.easeOut',
        onComplete: () => particle.destroy()
      })
    }

    // Auto-hide after 5 seconds
    this.time.delayedCall(5000, () => {
      this.tweens.add({
        targets: container,
        y: centerY - 400,
        alpha: 0,
        duration: 500,
        ease: 'Back.easeIn',
        onComplete: () => container.destroy()
      })
    })
  }

  // PAUSE MENU
  private togglePauseMenu() {
    if (this.isPaused) {
      this.closePauseMenu()
    } else {
      this.showPauseMenu()
    }
  }

  private showPauseMenu() {
    this.isPaused = true
    this.physics.pause()

    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const centerX = screenWidth / 2
    const centerY = screenHeight / 2

    // Dark overlay
    const overlay = this.add.rectangle(centerX, centerY, screenWidth * 2, screenHeight * 2, 0x000000, 0.85)
      .setScrollFactor(0).setDepth(15000)

    // Title
    const title = this.add.text(centerX, centerY - 150, '⏸️ PAUSED', {
      fontSize: '64px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15001)

    // Stats
    const stats = this.add.text(centerX, centerY - 60,
      `Level ${this.player.level} | Money: $${this.player.money} | Stage ${this.stageManager.getCurrentStageNumber()}`,
      {
        fontSize: '24px',
        color: '#f39c12',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(15001)

    // Resume button
    const resumeBg = this.add.rectangle(centerX, centerY + 20, 300, 60, 0x2ecc71)
      .setScrollFactor(0).setDepth(15001)
    const resumeLabel = this.add.text(centerX, centerY + 20, 'Resume (ESC)', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    resumeBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => resumeBg.setFillStyle(0x27ae60))
      .on('pointerout', () => resumeBg.setFillStyle(0x2ecc71))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        this.closePauseMenu()
      })

    // Restart button
    const restartBg = this.add.rectangle(centerX, centerY + 100, 300, 60, 0xe74c3c)
      .setScrollFactor(0).setDepth(15001)
    const restartLabel = this.add.text(centerX, centerY + 100, 'Restart', {
      fontSize: '24px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    restartBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => restartBg.setFillStyle(0xc0392b))
      .on('pointerout', () => restartBg.setFillStyle(0xe74c3c))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        this.scene.restart()
      })

    // UI Settings button
    const uiSettingsBg = this.add.rectangle(centerX, centerY + 165, 300, 50, 0x00d9ff)
      .setScrollFactor(0).setDepth(15001)
    const uiSettingsLabel = this.add.text(centerX, centerY + 165, '⚙️ UI Settings (U)', {
      fontSize: '20px',
      color: '#000000',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    uiSettingsBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => uiSettingsBg.setFillStyle(0x00b8d4))
      .on('pointerout', () => uiSettingsBg.setFillStyle(0x00d9ff))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        this.closePauseMenu()
        this.showUISettingsMenu()
      })

    // Audio controls title
    const audioTitle = this.add.text(centerX, centerY + 220, '🔊 AUDIO', {
      fontSize: '16px',
      color: '#3498db',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15001)

    // Mute All button
    const muteAllBg = this.add.rectangle(centerX, centerY + 260, 300, 40, 0x3498db)
      .setScrollFactor(0).setDepth(15001)
    const muteAllLabel = this.add.text(centerX, centerY + 260,
      this.audioManager.isMusicMuted() ? '🔇 Unmute All' : '🔊 Mute All', {
      fontSize: '18px',
      color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    muteAllBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => muteAllBg.setFillStyle(0x2980b9))
      .on('pointerout', () => muteAllBg.setFillStyle(0x3498db))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        const muted = this.audioManager.toggleAllMute()
        muteAllLabel.setText(muted ? '🔇 Unmute All' : '🔊 Mute All')
      })

    // Mute Music button
    const muteMusicBg = this.add.rectangle(centerX - 160, centerY + 310, 140, 40, 0x9b59b6)
      .setScrollFactor(0).setDepth(15001)
    const muteMusicLabel = this.add.text(centerX - 160, centerY + 310,
      this.audioManager.isMusicMuted() ? '🎵 OFF' : '🎵 ON', {
      fontSize: '14px',
      color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    muteMusicBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => muteMusicBg.setFillStyle(0x8e44ad))
      .on('pointerout', () => muteMusicBg.setFillStyle(0x9b59b6))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        const muted = this.audioManager.toggleMusicMute()
        muteMusicLabel.setText(muted ? '🎵 OFF' : '🎵 ON')
      })

    // Mute SFX button
    const muteSfxBg = this.add.rectangle(centerX + 160, centerY + 310, 140, 40, 0xe67e22)
      .setScrollFactor(0).setDepth(15001)
    const muteSfxLabel = this.add.text(centerX + 160, centerY + 310,
      this.audioManager.isSfxMuted() ? '🔔 OFF' : '🔔 ON', {
      fontSize: '14px',
      color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    muteSfxBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => muteSfxBg.setFillStyle(0xd35400))
      .on('pointerout', () => muteSfxBg.setFillStyle(0xe67e22))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        const muted = this.audioManager.toggleSfxMute()
        muteSfxLabel.setText(muted ? '🔔 OFF' : '🔔 ON')
      })

    // Save Game button
    const saveBg = this.add.rectangle(centerX - 160, centerY + 365, 280, 50, 0x1abc9c)
      .setScrollFactor(0).setDepth(15001)
    const saveLabel = this.add.text(centerX - 160, centerY + 365, '💾 Save', {
      fontSize: '22px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    saveBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => saveBg.setFillStyle(0x16a085))
      .on('pointerout', () => saveBg.setFillStyle(0x1abc9c))
      .on('pointerdown', async (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()

        // Quick save to current slot (or slot 1 if new game)
        const saveSlot = this.currentSaveSlot || 1
        this.currentSaveSlot = saveSlot // Track it for future saves

        // Signed-in users save to the cloud, guests to this device
        if (!this.saveOwnerId) {
          saveLabel.setText('❌ Not logged in')
          return
        }

        const result = await this.saveManager.saveGame(
          this.saveOwnerId,
          saveSlot,
          this.player,
          this.floorManager.getCurrentFloorNumber(),
          this.shopManager
        )

        // Show save result
        saveLabel.setText(result.success ? '✅ Saved!' : '❌ Failed')
        this.time.delayedCall(2000, () => {
          if (this.pauseMenuUI.includes(saveLabel)) {
            saveLabel.setText('💾 Save')
          }
        })
      })

    // Return to Menu button
    const menuBg = this.add.rectangle(centerX + 160, centerY + 365, 280, 50, 0x9b59b6)
      .setScrollFactor(0).setDepth(15001)
    const menuLabel = this.add.text(centerX + 160, centerY + 365, '🏠 Menu', {
      fontSize: '20px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(15002)

    menuBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => menuBg.setFillStyle(0x8e44ad))
      .on('pointerout', () => menuBg.setFillStyle(0x9b59b6))
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        this.closePauseMenu()
        this.scene.start('MenuScene')
      })

    this.pauseMenuUI = [overlay, title, stats, resumeBg, resumeLabel, restartBg, restartLabel,
      uiSettingsBg, uiSettingsLabel,
      audioTitle, muteAllBg, muteAllLabel, muteMusicBg, muteMusicLabel, muteSfxBg, muteSfxLabel,
      saveBg, saveLabel, menuBg, menuLabel]
  }

  private closePauseMenu() {
    this.isPaused = false
    this.physics.resume()

    this.pauseMenuUI.forEach(el => el.destroy())
    this.pauseMenuUI = []
  }

  // ========== UI SETTINGS SYSTEM ==========
  private loadUISettings() {
    try {
      const saved = localStorage.getItem('dotslayer_ui_settings')
      if (saved) {
        this.uiSettings = JSON.parse(saved)
      } else if (touchInput.active || this.scale.width < 600) {
        // Phone defaults: the activity feed, enemy tracker and number-key ability bar would sit under the thumbs.
        // Players can turn them back on in UI settings; a saved choice always wins.
        this.uiSettings.activityBox.visible = false
        this.uiSettings.enemyTracker.visible = false
        this.uiSettings.abilityBar.visible = false
      }
    } catch (e) {
      console.warn('Failed to load UI settings')
    }
  }

  private saveUISettings() {
    try {
      localStorage.setItem('dotslayer_ui_settings', JSON.stringify(this.uiSettings))
    } catch (e) {
      console.warn('Failed to save UI settings')
    }
  }

  private applyUISettings() {
    // Apply visibility settings
    if (this.killFeedBox?.container) {
      this.killFeedBox.container.setVisible(this.uiSettings.activityBox.visible)
    }
    if (this.floorDisplayUI?.container) {
      this.floorDisplayUI.container.setVisible(this.uiSettings.floorDisplay.visible)
    }
    if (this.enemyTrackerUI) {
      // The tracker is four loose objects (no container), so toggle each one
      const v = this.uiSettings.enemyTracker.visible
      const t: any = this.enemyTrackerUI
      ;[t.bg, t.title, t.distText, t.arrow].forEach((o: any) => o?.setVisible?.(v))
    }
    // Ability bar visibility
    this.abilityHotbarUI.forEach((slot: any) => {
      if (slot.slotBg) slot.slotBg.setVisible(this.uiSettings.abilityBar.visible)
      if (slot.slotBorder) slot.slotBorder.setVisible(this.uiSettings.abilityBar.visible)
      if (slot.keyText) slot.keyText.setVisible(this.uiSettings.abilityBar.visible)
      if (slot.icon) slot.icon.setVisible(this.uiSettings.abilityBar.visible)
      if (slot.emptyText) slot.emptyText.setVisible(this.uiSettings.abilityBar.visible)
      if (!this.uiSettings.abilityBar.visible) {
        slot.cooldownOverlay?.setVisible(false)
        slot.cooldownText?.setVisible(false)
      }
    })
  }

  private toggleUISettings() {
    if (this.isUISettingsOpen) {
      this.closeUISettingsMenu()
    } else {
      this.showUISettingsMenu()
    }
  }

  private showUISettingsMenu() {
    this.isUISettingsOpen = true
    this.physics.pause()

    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const centerX = screenWidth / 2
    const centerY = screenHeight / 2

    // Dark overlay
    const overlay = this.add.rectangle(centerX, centerY, screenWidth * 2, screenHeight * 2, 0x000000, 0.9)
      .setScrollFactor(0).setDepth(16000)
      .setInteractive()
      .on('pointerdown', (p: any, x: number, y: number, e: any) => e.stopPropagation())

    // Title
    const title = this.add.text(centerX, centerY - 200, '⚙️ UI SETTINGS', {
      fontSize: '48px',
      color: '#00d9ff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(16001)

    const subtitle = this.add.text(centerX, centerY - 150, 'Toggle visibility of HUD elements • Press U or ESC to close', {
      fontSize: '16px',
      color: '#888888',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(16001)

    this.uiSettingsMenuUI = [overlay, title, subtitle]

    // UI Element toggles
    const elements = [
      { key: 'activityBox', name: '📢 Activity Feed', icon: '📢' },
      { key: 'floorDisplay', name: '🏢 Floor Display', icon: '🏢' },
      { key: 'enemyTracker', name: '🎯 Enemy Tracker', icon: '🎯' },
      { key: 'abilityBar', name: '⚡ Ability Bar (1-9)', icon: '⚡' },
    ]

    elements.forEach((el, index) => {
      const y = centerY - 60 + index * 70
      const setting = this.uiSettings[el.key as keyof typeof this.uiSettings]

      // Toggle background
      const toggleBg = this.add.rectangle(centerX, y, 400, 55, setting.visible ? 0x2ecc71 : 0x555555, 0.9)
        .setScrollFactor(0).setDepth(16001)
        .setStrokeStyle(2, 0x00d9ff, 0.5)

      // Label
      const label = this.add.text(centerX - 150, y, el.name, {
        fontSize: '22px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(16002)

      // Status
      const status = this.add.text(centerX + 150, y, setting.visible ? '✅ ON' : '❌ OFF', {
        fontSize: '20px',
        color: setting.visible ? '#2ecc71' : '#e74c3c',
        fontStyle: 'bold',
      }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(16002)

      toggleBg.setInteractive({ useHandCursor: true })
        .on('pointerover', () => toggleBg.setStrokeStyle(3, 0x00d9ff, 1))
        .on('pointerout', () => toggleBg.setStrokeStyle(2, 0x00d9ff, 0.5))
        .on('pointerdown', (p: any, x: number, y: number, e: any) => {
          e.stopPropagation()
          // Toggle setting
          setting.visible = !setting.visible
          toggleBg.setFillStyle(setting.visible ? 0x2ecc71 : 0x555555, 0.9)
          status.setText(setting.visible ? '✅ ON' : '❌ OFF')
          status.setColor(setting.visible ? '#2ecc71' : '#e74c3c')
          this.applyUISettings()
          this.saveUISettings()
        })

      this.uiSettingsMenuUI.push(toggleBg, label, status)
    })

    // Close button
    const closeBg = this.add.rectangle(centerX, centerY + 200, 200, 50, 0xe74c3c)
      .setScrollFactor(0).setDepth(16001)
    const closeLabel = this.add.text(centerX, centerY + 200, 'Close (U/ESC)', {
      fontSize: '20px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(16002)

    closeBg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => closeBg.setFillStyle(0xc0392b))
      .on('pointerout', () => closeBg.setFillStyle(0xe74c3c))
      .on('pointerdown', (p: any, x: number, y: number, e: any) => {
        e.stopPropagation()
        this.closeUISettingsMenu()
      })

    this.uiSettingsMenuUI.push(closeBg, closeLabel)
  }

  private closeUISettingsMenu() {
    this.isUISettingsOpen = false
    if (!this.isPaused) {
      this.physics.resume()
    }
    this.uiSettingsMenuUI.forEach(el => el.destroy())
    this.uiSettingsMenuUI = []
  }

  // Auto-save system
  private setupAutoSave() {
    // Only auto-save if there is a save owner (signed-in user or local guest)
    if (!this.saveOwnerId) return

    // Auto-save every 60 seconds
    this.autoSaveTimer = this.time.addEvent({
      delay: 60000, // 60 seconds
      callback: () => this.performAutoSave(),
      loop: true
    })

    // Also save when completing a floor (handled in completeFloor)
  }

  private async performAutoSave() {
    // Don't auto-save if paused, dead, or no user
    if (this.isPaused || this.player.isDead() || !this.saveOwnerId) return

    // Don't save too frequently
    const now = Date.now()
    if (now - this.lastAutoSave < 30000) return // Min 30 seconds between saves

    const saveSlot = this.currentSaveSlot || 1
    this.currentSaveSlot = saveSlot

    try {
      const result = await this.saveManager.saveGame(
        this.saveOwnerId,
        saveSlot,
        this.player,
        this.floorManager.getCurrentFloorNumber(),
        this.shopManager,
        {
          totalKills: this.runStats.totalKills,
          totalMoney: this.runStats.totalMoney,
          highestCombo: this.runStats.highestCombo,
          bossesKilled: this.runStats.bossesKilled,
          startTime: this.runStats.startTime
        }
      )

      if (result.success) {
        this.lastAutoSave = now
        // Show subtle notification
        this.addKillFeedMessage('💾 Auto-saved', '#888', 2000)
      }
    } catch (error) {
      console.error('Auto-save failed:', error)
    }
  }

  // Public method called by GameWrapper before destroying the game
  // This saves the game and stops music when navigating away (e.g., to hub)
  public async cleanupBeforeExit(): Promise<void> {
    console.log('GameSceneV3: Cleaning up before exit...')

    // Stop the music immediately
    if (this.audioManager) {
      this.audioManager.cleanup()
    }

    // Stop the auto-save timer
    if (this.autoSaveTimer) {
      this.autoSaveTimer.remove()
      this.autoSaveTimer = null
    }

    // Perform a final save if player is alive and we have user info
    if (this.player && !this.player.isDead() && this.saveOwnerId) {
      try {
        const saveSlot = this.currentSaveSlot || 1
        await this.saveManager.saveGame(
          this.saveOwnerId,
          saveSlot,
          this.player,
          this.floorManager.getCurrentFloorNumber(),
          this.shopManager,
          {
            totalKills: this.runStats.totalKills,
            totalMoney: this.runStats.totalMoney,
            highestCombo: this.runStats.highestCombo,
            bossesKilled: this.runStats.bossesKilled,
            startTime: this.runStats.startTime
          }
        )
        console.log('GameSceneV3: Auto-saved before exit')
      } catch (error) {
        console.error('Failed to save before exit:', error)
      }
    }
  }

  private gameOver() {
    // Prevent multiple game over calls
    if (this.isGameOver) return

    // GUARDIAN SET: Auto-revive with 30% HP
    if (this.hasAutoRevive) {
      this.hasAutoRevive = false // One-time use
      const reviveHP = Math.floor(this.player.maxHealth * (this.activeSetEffects.autoReviveHPPct || 30) / 100)
      this.player.health = reviveHP
      this.addKillFeedMessage('🛡️ GUARDIAN SET — Auto-Revive!', '#2ecc71', 5000)
      this.cameras.main.flash(500, 46, 204, 113)
      return
    }

    // CONVERGENCE UPDATE: Prestige extra life
    if (this.player.checkPrestigeExtraLife()) {
      this.cameras.main.flash(500, 255, 215, 0)
      return
    }

    // NEXUS UPDATE: Artifact revive (Phoenix Plume)
    const reviveEffect = this.player.onPlayerDeathArtifact()
    if (reviveEffect) {
      this.executeArtifactEffect(reviveEffect, this.player.x, this.player.y)
      return
    }

    // CONVERGENCE UPDATE: Season pass points for floor completion
    const finalFloor = this.floorManager.getCurrentFloorNumber()
    getSeasonPassManager().addPoints(finalFloor * 10, 'floor_clear')

    this.isGameOver = true

    // Stop all physics and game systems
    this.physics.pause()

    // Play death sound and stop music
    this.audioManager.playSound('death')
    this.audioManager.stopMusic()

    // Stop challenge/survival timers
    if (this.challengeTimerEvent) this.challengeTimerEvent.remove()
    if (this.survivalSpawnTimer) this.survivalSpawnTimer.remove()
    if (this.bossRushRestTimer) this.bossRushRestTimer.remove()

    // INFINITE HORIZONS: End challenge mode and save records
    if (this.activeChallengeMode) {
      const mode = this.activeChallengeMode.id
      let additionalScore = 0
      if (mode === 'hardcore' || mode === 'speed_run') {
        additionalScore = this.floorManager.getCurrentFloorNumber()
      }
      const record = challengeModes.endChallenge(false, additionalScore)
      if (record) {
        this.addKillFeedMessage(`📊 ${this.activeChallengeMode.name}: ${record.details}`, '#f39c12', 8000)
      }
    }

    // INFINITE HORIZONS: End endless mode run
    if (this.isEndlessMode) {
      endlessMode.endRun()
    }

    // EVOLUTION UPDATE: Record run in codex
    try {
      const finalFloor2 = this.floorManager.getCurrentFloorNumber()
      codexSystem.recordRun({
        floorReached: finalFloor2,
        totalKills: this.runStats.totalKills,
        bossesKilled: this.runStats.bossesKilled,
        timePlayed: Date.now() - this.runStats.startTime,
        score: this.runStats.totalKills * 10 + finalFloor2 * 100,
        goldEarned: this.runStats.totalMoney,
        itemsCollected: this.itemsCollectedThisRun,
        legendariesFound: this.legendariesCollectedThisRun,
        highestCombo: this.runStats.highestCombo,
        damageDealt: this.runStats.damageDealt,
        damageTaken: this.runStats.damageTaken,
        causeOfDeath: 'Killed by enemies',
        playerClass: this.player.playerClass?.id || 'unknown',
        weaponUsed: this.player.getCurrentWeaponName(),
        artifactUsed: this.player.equippedArtifact?.name || 'None',
        isVictory: false,
        gameMode: this.isEndlessMode ? 'endless' : (this.activeChallengeMode?.id || 'standard'),
      })
      codexSystem.forceSave()
      eventSystem.resetForNewRun()
    } catch (e) { /* ignore */ }

    // Save cross-game synergy stats
    this.saveSynergyStats(false)

    // Show single unified game over screen (no more overlapping popups!)
    this.showLeaderboardPrompt(false)
  }

  // Save stats to cross-game synergy service
  private saveSynergyStats(victory: boolean) {
    try {
      const currentFloor = this.floorManager.getCurrentFloorNumber()
      const existingStats = crossGameSynergy.getSlayerStats()

      crossGameSynergy.saveSlayerStats({
        highestFloor: Math.max(existingStats.highestFloor, currentFloor),
        totalKills: existingStats.totalKills + this.runStats.totalKills,
        bossesKilled: existingStats.bossesKilled + this.runStats.bossesKilled,
        gamesWon: existingStats.gamesWon + (victory ? 1 : 0),
        totalPlaytime: existingStats.totalPlaytime + (Date.now() - this.runStats.startTime)
      })
    } catch (e) {
      console.warn('Failed to save synergy stats:', e)
    }
  }

  private gameWon() {
    // Prevent multiple calls
    if (this.isGameOver) return
    this.isGameOver = true

    // Stop all physics
    this.physics.pause()

    // Stop challenge timers
    if (this.challengeTimerEvent) this.challengeTimerEvent.remove()
    if (this.survivalSpawnTimer) this.survivalSpawnTimer.remove()
    if (this.bossRushRestTimer) this.bossRushRestTimer.remove()

    // End challenge mode if active (victory)
    if (this.activeChallengeMode) {
      const mode = this.activeChallengeMode.id
      let additionalScore = 0
      if (mode === 'speed_run') {
        additionalScore = this.floorManager.getCurrentFloorNumber()
      }
      challengeModes.endChallenge(true, additionalScore)
    }

    // End endless mode if active
    if (this.isEndlessMode) {
      endlessMode.endRun()
    }

    // EVOLUTION UPDATE: Record victorious run in codex
    try {
      const victoryFloor = this.floorManager.getCurrentFloorNumber()
      codexSystem.recordRun({
        floorReached: victoryFloor,
        totalKills: this.runStats.totalKills,
        bossesKilled: this.runStats.bossesKilled,
        timePlayed: Date.now() - this.runStats.startTime,
        score: this.runStats.totalKills * 10 + victoryFloor * 100 + 5000,
        goldEarned: this.runStats.totalMoney,
        itemsCollected: this.itemsCollectedThisRun,
        legendariesFound: this.legendariesCollectedThisRun,
        highestCombo: this.runStats.highestCombo,
        damageDealt: this.runStats.damageDealt,
        damageTaken: this.runStats.damageTaken,
        causeOfDeath: 'Victory!',
        playerClass: this.player.playerClass?.id || 'unknown',
        weaponUsed: this.player.getCurrentWeaponName(),
        artifactUsed: this.player.equippedArtifact?.name || 'None',
        isVictory: true,
        gameMode: this.isEndlessMode ? 'endless' : (this.activeChallengeMode?.id || 'standard'),
      })
      codexSystem.forceSave()
      eventSystem.resetForNewRun()
    } catch (e) { /* ignore */ }

    // Save cross-game synergy stats - VICTORY!
    this.saveSynergyStats(true)

    // Show single unified victory screen (no more overlapping popups!)
    this.showLeaderboardPrompt(true)
  }

  private createInitialBackground() {
    // DotSlayer sci-fi background
    const graphics = this.add.graphics().setDepth(-100)

    // Deep space blue background
    graphics.fillStyle(0x0a1929, 1)
    graphics.fillRect(0, 0, this.worldWidth, this.worldHeight)

    // Cyan grid
    graphics.lineStyle(1, 0x05878a, 0.3)
    const gridSize = 64

    for (let x = 0; x <= this.worldWidth; x += gridSize) {
      graphics.lineBetween(x, 0, x, this.worldHeight)
    }

    for (let y = 0; y <= this.worldHeight; y += gridSize) {
      graphics.lineBetween(0, y, this.worldWidth, y)
    }
  }

  private createStageBackground() {
    // Legacy function - no longer used
  }

  private showStageIntro() {
    const stage = this.stageManager.getCurrentStage()

    const introText = this.add.text(
      this.cameras.main.width / 2,
      this.cameras.main.height / 2,
      `STAGE ${stage.stageNumber}\n${stage.name}\n\nEnemies: ${stage.enemyCount}`,
      {
        fontSize: '48px',
        color: '#f39c12',
        fontStyle: 'bold',
        align: 'center',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(2000)

    this.tweens.add({
      targets: introText,
      alpha: 0,
      duration: 3000,
      delay: 1000,
      onComplete: () => introText.destroy(),
    })
  }

  private createExplosion(x: number, y: number, isBig: boolean = false) {
    const particleCount = isBig ? 30 : 15
    const radius = isBig ? 80 : 40

    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2
      const distance = Phaser.Math.Between(0, radius)

      const particle = this.add.circle(x, y, isBig ? 8 : 4, isBig ? 0xff6b00 : 0xff0000)

      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0,
        duration: 600,
        onComplete: () => particle.destroy(),
      })
    }

    // Flash
    const flash = this.add.circle(x, y, isBig ? 60 : 30, 0xffffff, 0.8)
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 2,
      duration: 300,
      onComplete: () => flash.destroy(),
    })

    if (isBig) {
      this.cameras.main.shake(150, 0.003)
    }
  }

  // EPIC ORBITAL STRIKE EFFECT!
  private createOrbitalStrikeEffect(x: number, y: number) {
    // Warning indicator
    const warning = this.add.circle(x, y, 100, 0xff0000, 0.3)
    warning.setStrokeStyle(4, 0xff0000, 0.8)

    // Pulsing warning
    this.tweens.add({
      targets: warning,
      scale: { from: 0.5, to: 1.2 },
      alpha: { from: 0.5, to: 0.1 },
      duration: 300,
      repeat: 3,
      onComplete: () => {
        warning.destroy()

        // IMPACT!
        this.visualEffects.screenFlash(0xff6600, 0.6, 200)
        this.visualEffects.shakeScreen('extreme')

        // Create massive explosion
        for (let wave = 0; wave < 5; wave++) {
          this.time.delayedCall(wave * 100, () => {
            const waveRadius = 50 + wave * 40
            const ring = this.add.circle(x, y, waveRadius, 0xff6600, 0)
              .setStrokeStyle(8 - wave, 0xff6600, 1 - wave * 0.15)
              .setDepth(5000)

            this.tweens.add({
              targets: ring,
              scale: 3,
              alpha: 0,
              duration: 500,
              ease: 'Cubic.easeOut',
              onComplete: () => ring.destroy()
            })
          })
        }

        // Particle explosion
        for (let i = 0; i < 50; i++) {
          const angle = (i / 50) * Math.PI * 2
          const speed = Phaser.Math.Between(100, 300)
          const colors = [0xff6600, 0xff0000, 0xffff00, 0xffffff]

          const particle = this.add.circle(x, y, Phaser.Math.Between(4, 12), Phaser.Math.RND.pick(colors))
            .setDepth(5000)

          this.tweens.add({
            targets: particle,
            x: x + Math.cos(angle) * speed,
            y: y + Math.sin(angle) * speed,
            alpha: 0,
            scale: 0,
            duration: Phaser.Math.Between(500, 1000),
            ease: 'Cubic.easeOut',
            onComplete: () => particle.destroy()
          })
        }

        // Damage enemies in radius
        const damageRadius = 200
        const strikeDamage = 500

        this.enemies.children.entries.forEach((enemy: any) => {
          if (enemy.active) {
            const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
            if (dist < damageRadius) {
              const falloff = 1 - (dist / damageRadius)
              const damage = Math.floor(strikeDamage * falloff)
              enemy.takeDamage(damage)
              this.visualEffects.showDamageNumber(enemy.x, enemy.y, damage, true)

              if (enemy.isDead()) {
                this.enemiesKilled++
                this.runStats.totalKills++
                enemy.destroy()
              }
            }
          }
        })

        this.bosses.children.entries.forEach((boss: any) => {
          if (boss.active) {
            const dist = Phaser.Math.Distance.Between(x, y, boss.x, boss.y)
            if (dist < damageRadius) {
              const falloff = 1 - (dist / damageRadius)
              const damage = Math.floor(strikeDamage * falloff)
              boss.takeDamage(damage)
              this.visualEffects.showDamageNumber(boss.x, boss.y, damage, true)
            }
          }
        })

        this.addKillFeedMessage('☄️ ORBITAL STRIKE!', '#ff6600', 3000)
      }
    })
  }

  // HELPER: Handle enemy death with rewards and effects
  private handleEnemyDeath(enemy: any) {
    if (!enemy || !enemy.active) return

    // Track kills
    this.enemiesKilled++
    this.runStats.totalKills++
    this.runStats.enemiesKilledThisRun++

    // INFINITE HORIZONS: Track weapon mastery kills
    try {
      const weaponName = this.player.getCurrentWeaponName()
      if (weaponName) weaponMastery.recordKill(weaponName)
    } catch (e) { /* ignore */ }

    // INFINITE HORIZONS: Track challenge mode kills
    if (this.activeChallengeMode) {
      challengeModes.recordKill(false)
    }
    if (this.isEndlessMode) {
      endlessMode.recordKills(1)
    }

    // Award money and XP (apply modifier + challenge mode multipliers)
    let goldMult = this.activeModifierEffects.goldMult || 1
    let xpMult = this.activeModifierEffects.xpMult || 1
    // Stack challenge mode multipliers
    if (this.activeChallengeMode) {
      goldMult *= this.activeChallengeMode.settings.goldMult
      xpMult *= this.activeChallengeMode.settings.xpMult
    }
    // Stack set bonus gold multiplier
    if (this.activeSetEffects.goldMult) {
      goldMult *= this.activeSetEffects.goldMult
    }
    const money = Math.floor((enemy.reward || 50) * goldMult)
    const xp = Math.floor((enemy.xpReward || Math.floor((enemy.reward || 50) / 2)) * xpMult)
    this.player.addMoney(money)
    this.player.addXP(xp)
    this.runStats.totalMoney += money

    // INFINITE HORIZONS: Lifesteal from vampiric modifier
    if (this.activeModifierEffects.playerLifesteal && this.activeModifierEffects.playerLifesteal > 0) {
      const healAmount = Math.floor(money * this.activeModifierEffects.playerLifesteal)
      if (healAmount > 0) this.player.heal(healAmount)
    }

    // Visual effects
    try {
      // EVOLUTION UPDATE: Use cosmetic kill effect
      try {
        const killEffect = cosmeticSystem.getActiveKillEffect()
        if (killEffect.effectType !== 'explosion') {
          this.visualEffects.createKillEffect(enemy.x, enemy.y, killEffect.effectType, killEffect.color, 1)
        } else {
          this.visualEffects.createDeathExplosion(enemy.x, enemy.y, enemy.color || 0xff0000, 1)
        }
      } catch (e) {
        this.visualEffects.createDeathExplosion(enemy.x, enemy.y, enemy.color || 0xff0000, 1)
      }
      this.visualEffects.showMoneyGain(enemy.x, enemy.y - 20, money)
    } catch (e) {
      // Silently ignore visual errors
    }

    // Chance to drop power-up
    this.powerUpManager.tryDropPowerUp(enemy.x, enemy.y)

    // Destroy enemy
    enemy.destroy()
  }

  // FREEZE POWER-UP: Freeze all enemies in place
  private freezeAllEnemies(duration: number) {
    // Create visual freeze effect
    this.visualEffects.screenFlash(0x00bfff, 0.3, 200)

    // Freeze all enemies
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active && enemy.body) {
        // Store original speed and stop enemy
        const originalSpeed = enemy.speed || 100
        enemy.speed = 0
        enemy.body.setVelocity(0, 0)
        enemy.setTint(0x00bfff) // Ice blue tint

        // Unfreeze after duration
        this.time.delayedCall(duration, () => {
          if (enemy.active) {
            enemy.speed = originalSpeed
            enemy.clearTint()
          }
        })
      }
    })

    // Also freeze bosses (but they thaw faster)
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active && boss.body) {
        const originalSpeed = boss.moveSpeed || 150
        boss.moveSpeed = 0
        boss.body.setVelocity(0, 0)
        boss.setTint(0x00bfff)

        // Bosses thaw in half the time
        this.time.delayedCall(duration / 2, () => {
          if (boss.active) {
            boss.moveSpeed = originalSpeed
            boss.clearTint()
          }
        })
      }
    })

    this.addKillFeedMessage('❄️ ALL ENEMIES FROZEN!', '#00bfff', 2000)
  }

  // NUKE POWER-UP: Destroy all enemies on screen
  private nukeAllEnemies() {
    let killCount = 0
    let totalReward = 0

    // Create expanding shockwave effect
    for (let wave = 0; wave < 8; wave++) {
      this.time.delayedCall(wave * 50, () => {
        const ring = this.add.circle(
          this.cameras.main.scrollX + this.cameras.main.width / 2,
          this.cameras.main.scrollY + this.cameras.main.height / 2,
          50 + wave * 100,
          0xff0000, 0
        ).setStrokeStyle(10 - wave, 0xff0000, 1 - wave * 0.1).setDepth(5000)

        this.tweens.add({
          targets: ring,
          scale: 2,
          alpha: 0,
          duration: 400,
          ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy()
        })
      })
    }

    // Kill all enemies
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        // Explosion effect at enemy position
        this.visualEffects.createExplosion(enemy.x, enemy.y)

        // Reward
        const reward = enemy.reward || 50
        totalReward += reward
        this.player.addMoney(reward)
        this.player.addXP(Math.floor(reward / 2))

        killCount++
        this.enemiesKilled++
        this.runStats.totalKills++
        enemy.destroy()
      }
    })

    // Damage bosses significantly (but don't instant-kill)
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const damage = Math.floor(boss.maxHealth * 0.3) // 30% max HP damage
        boss.takeDamage(damage)
        this.visualEffects.showDamageNumber(boss.x, boss.y, damage, true)
        this.visualEffects.createExplosion(boss.x, boss.y)

        if (boss.isDead()) {
          killCount++
          this.enemiesKilled++
          this.runStats.bossesKilled++
          boss.destroy()
        }
      }
    })

    // Show reward
    this.addKillFeedMessage(`☢️ NUKE! ${killCount} enemies destroyed! +$${totalReward}`, '#ff0000', 3000)
  }

  // ═══════════════════════════════════════════════════════════════
  // LEGENDARY POWER-UP EFFECTS - EPIC DESTRUCTION!
  // ═══════════════════════════════════════════════════════════════

  private meteorStormTimer: Phaser.Time.TimerEvent | null = null

  // METEOR STORM: Rain meteors from the sky!
  private startMeteorStorm(duration: number) {
    this.addKillFeedMessage('☄️ METEOR STORM! Destruction from above!', '#ff6600', 3000)

    // Spawn meteors every 200ms
    this.meteorStormTimer = this.time.addEvent({
      delay: 200,
      callback: () => this.spawnMeteor(),
      callbackScope: this,
      repeat: Math.floor(duration / 200) - 1
    })
  }

  private spawnMeteor() {
    // Random position within camera view
    const x = this.cameras.main.scrollX + Math.random() * this.cameras.main.width
    const y = this.cameras.main.scrollY - 100 // Start above screen

    // Create meteor visual
    const meteor = this.add.circle(x, y, 20, 0xff6600, 1).setDepth(2000)
    const trail = this.add.circle(x, y, 15, 0xff0000, 0.5).setDepth(1999)

    // Target position
    const targetX = x + (Math.random() - 0.5) * 200
    const targetY = y + this.cameras.main.height + 200

    // Animate meteor falling
    this.tweens.add({
      targets: [meteor, trail],
      x: targetX,
      y: targetY,
      duration: 800,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        trail.setPosition(meteor.x, meteor.y - 20)
      },
      onComplete: () => {
        // Impact explosion
        this.createMeteorImpact(meteor.x, meteor.y)
        meteor.destroy()
        trail.destroy()
      }
    })
  }

  private createMeteorImpact(x: number, y: number) {
    // Visual explosion
    for (let ring = 0; ring < 3; ring++) {
      const explosion = this.add.circle(x, y, 20 + ring * 30, 0xff6600, 0.5).setDepth(3000)
      this.tweens.add({
        targets: explosion,
        scale: 2,
        alpha: 0,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => explosion.destroy()
      })
    }

    // Damage enemies in radius
    const impactRadius = 100
    const damage = 500

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
        if (dist < impactRadius) {
          enemy.takeDamage(damage)
          this.visualEffects.showDamageNumber(enemy.x, enemy.y, damage, true)
          if (enemy.isDead()) {
            this.handleEnemyDeath(enemy)
          }
        }
      }
    })

    // Damage bosses too
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const dist = Phaser.Math.Distance.Between(x, y, boss.x, boss.y)
        if (dist < impactRadius * 1.5) {
          boss.takeDamage(damage)
          this.visualEffects.showDamageNumber(boss.x, boss.y, damage, true)
        }
      }
    })
  }

  private laserBeamGraphics: Phaser.GameObjects.Graphics | null = null
  private laserBeamTimer: Phaser.Time.TimerEvent | null = null

  // LASER BEAM: Continuous death ray!
  private startLaserBeam(duration: number) {
    this.addKillFeedMessage('⚡ LASER BEAM! Continuous destruction!', '#00ff00', 3000)

    this.laserBeamGraphics = this.add.graphics().setDepth(3000)

    // Update laser every 50ms
    this.laserBeamTimer = this.time.addEvent({
      delay: 50,
      callback: () => this.updateLaserBeam(),
      callbackScope: this,
      repeat: Math.floor(duration / 50) - 1
    })

    // Clean up when done
    this.time.delayedCall(duration, () => {
      if (this.laserBeamGraphics) {
        this.laserBeamGraphics.destroy()
        this.laserBeamGraphics = null
      }
    })
  }

  private updateLaserBeam() {
    if (!this.laserBeamGraphics || !this.player.isLaserBeamActive()) return

    // Clear previous beam
    this.laserBeamGraphics.clear()

    // Draw laser from player to cursor
    const pointer = this.input.activePointer
    const worldX = pointer.worldX
    const worldY = pointer.worldY

    // Draw glowing laser beam
    this.laserBeamGraphics.lineStyle(15, 0x00ff00, 0.3)
    this.laserBeamGraphics.lineBetween(this.player.x, this.player.y, worldX, worldY)
    this.laserBeamGraphics.lineStyle(8, 0x00ff00, 0.6)
    this.laserBeamGraphics.lineBetween(this.player.x, this.player.y, worldX, worldY)
    this.laserBeamGraphics.lineStyle(3, 0xffffff, 1)
    this.laserBeamGraphics.lineBetween(this.player.x, this.player.y, worldX, worldY)

    // Damage enemies along the beam
    const damage = 100
    const line = new Phaser.Geom.Line(this.player.x, this.player.y, worldX, worldY)

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const point = new Phaser.Geom.Point(enemy.x, enemy.y)
        const nearestPoint = Phaser.Geom.Line.GetNearestPoint(line, point)
        const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, nearestPoint.x, nearestPoint.y)

        if (dist < 30) {
          enemy.takeDamage(damage)
          this.visualEffects.showDamageNumber(enemy.x, enemy.y, damage, false)
          if (enemy.isDead()) {
            this.handleEnemyDeath(enemy)
          }
        }
      }
    })

    // Damage bosses too
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const point = new Phaser.Geom.Point(boss.x, boss.y)
        const nearestPoint = Phaser.Geom.Line.GetNearestPoint(line, point)
        const dist = Phaser.Math.Distance.Between(boss.x, boss.y, nearestPoint.x, nearestPoint.y)

        if (dist < 50) {
          boss.takeDamage(damage)
          this.visualEffects.showDamageNumber(boss.x, boss.y, damage, false)
        }
      }
    })
  }

  private blackHoleGraphics: Phaser.GameObjects.Graphics | null = null
  private blackHoleX = 0
  private blackHoleY = 0
  private blackHoleActive = false

  // BLACK HOLE: Pull all enemies to their doom!
  private createBlackHole(duration: number, x: number, y: number) {
    this.addKillFeedMessage('🌀 BLACK HOLE! All enemies drawn to doom!', '#4b0082', 3000)

    this.blackHoleX = x
    this.blackHoleY = y
    this.blackHoleActive = true

    // Create visual
    this.blackHoleGraphics = this.add.graphics().setDepth(1500)

    // Update black hole effect
    const blackHoleTimer = this.time.addEvent({
      delay: 50,
      callback: () => this.updateBlackHole(),
      callbackScope: this,
      repeat: Math.floor(duration / 50) - 1
    })

    // Clean up when done
    this.time.delayedCall(duration, () => {
      this.blackHoleActive = false
      if (this.blackHoleGraphics) {
        // Final implosion effect
        this.cameras.main.shake(300, 0.02)
        this.damageBlackHoleArea()
        this.blackHoleGraphics.destroy()
        this.blackHoleGraphics = null
      }
    })
  }

  private updateBlackHole() {
    if (!this.blackHoleGraphics || !this.blackHoleActive) return

    this.blackHoleGraphics.clear()

    // Draw swirling black hole
    const time = this.time.now / 100
    for (let ring = 0; ring < 5; ring++) {
      const radius = 30 + ring * 20
      const alpha = 0.8 - ring * 0.15
      this.blackHoleGraphics.lineStyle(5, 0x4b0082, alpha)
      this.blackHoleGraphics.strokeCircle(this.blackHoleX, this.blackHoleY, radius)
    }

    // Draw inner core
    this.blackHoleGraphics.fillStyle(0x000000, 1)
    this.blackHoleGraphics.fillCircle(this.blackHoleX, this.blackHoleY, 25)

    // Pull enemies toward black hole
    const pullStrength = 5
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, this.blackHoleX, this.blackHoleY)
        const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.blackHoleX, this.blackHoleY)

        if (dist > 30) {
          enemy.x += Math.cos(angle) * pullStrength * (200 / dist)
          enemy.y += Math.sin(angle) * pullStrength * (200 / dist)
        }

        // Damage enemies that get too close
        if (dist < 50) {
          enemy.takeDamage(50)
          if (enemy.isDead()) {
            this.handleEnemyDeath(enemy)
          }
        }
      }
    })
  }

  private damageBlackHoleArea() {
    const damage = 1000
    const radius = 150

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.blackHoleX, this.blackHoleY)
        if (dist < radius) {
          enemy.takeDamage(damage)
          this.visualEffects.showDamageNumber(enemy.x, enemy.y, damage, true)
          if (enemy.isDead()) {
            this.handleEnemyDeath(enemy)
          }
        }
      }
    })
  }

  private chainLightningActive = false

  // CHAIN LIGHTNING: Zap between enemies!
  private startChainLightning(duration: number) {
    this.addKillFeedMessage('⚡ CHAIN LIGHTNING! Zap them all!', '#00ffff', 3000)
    this.chainLightningActive = true

    // Trigger chain lightning every 500ms
    const lightningTimer = this.time.addEvent({
      delay: 500,
      callback: () => this.triggerChainLightning(),
      callbackScope: this,
      repeat: Math.floor(duration / 500) - 1
    })

    this.time.delayedCall(duration, () => {
      this.chainLightningActive = false
    })
  }

  private triggerChainLightning() {
    if (!this.chainLightningActive) return

    // Find nearest enemy to player
    let closestEnemy: any = null
    let closestDist = Infinity

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
        if (dist < closestDist && dist < 500) {
          closestDist = dist
          closestEnemy = enemy
        }
      }
    })

    if (!closestEnemy) return

    // Chain from enemy to enemy
    const chainTargets: any[] = [closestEnemy]
    let lastTarget = closestEnemy

    for (let i = 0; i < 8; i++) {
      let nextTarget: any = null
      let nextDist = Infinity

      this.enemies.children.entries.forEach((enemy: any) => {
        if (enemy.active && !chainTargets.includes(enemy)) {
          const dist = Phaser.Math.Distance.Between(lastTarget.x, lastTarget.y, enemy.x, enemy.y)
          if (dist < nextDist && dist < 200) {
            nextDist = dist
            nextTarget = enemy
          }
        }
      })

      if (nextTarget) {
        chainTargets.push(nextTarget)
        lastTarget = nextTarget
      } else {
        break
      }
    }

    // Draw lightning and damage
    const graphics = this.add.graphics().setDepth(3000)

    // Lightning from player to first enemy
    this.drawLightningBolt(graphics, this.player.x, this.player.y, chainTargets[0].x, chainTargets[0].y)

    // Chain between enemies
    for (let i = 0; i < chainTargets.length - 1; i++) {
      this.drawLightningBolt(graphics, chainTargets[i].x, chainTargets[i].y, chainTargets[i + 1].x, chainTargets[i + 1].y)
    }

    // Damage all targets
    const damage = 200
    chainTargets.forEach((enemy, index) => {
      const chainDamage = Math.floor(damage * (1 - index * 0.1)) // Damage decreases along chain
      enemy.takeDamage(chainDamage)
      this.visualEffects.showDamageNumber(enemy.x, enemy.y, chainDamage, true)

      if (enemy.isDead()) {
        this.handleEnemyDeath(enemy)
      }
    })

    // Fade out lightning
    this.tweens.add({
      targets: graphics,
      alpha: 0,
      duration: 200,
      onComplete: () => graphics.destroy()
    })
  }

  private drawLightningBolt(graphics: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number) {
    const segments = 8
    const points: { x: number; y: number }[] = [{ x: x1, y: y1 }]

    for (let i = 1; i < segments; i++) {
      const t = i / segments
      const baseX = x1 + (x2 - x1) * t
      const baseY = y1 + (y2 - y1) * t
      const offset = (Math.random() - 0.5) * 30

      // Perpendicular offset
      const angle = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2
      points.push({
        x: baseX + Math.cos(angle) * offset,
        y: baseY + Math.sin(angle) * offset
      })
    }
    points.push({ x: x2, y: y2 })

    // Draw glow
    graphics.lineStyle(8, 0x00ffff, 0.3)
    graphics.beginPath()
    graphics.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y)
    }
    graphics.strokePath()

    // Draw core
    graphics.lineStyle(3, 0xffffff, 1)
    graphics.beginPath()
    graphics.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y)
    }
    graphics.strokePath()
  }

  private shadowClone: Phaser.GameObjects.Sprite | null = null
  private shadowCloneTimer: Phaser.Time.TimerEvent | null = null

  // SHADOW CLONE: AI-controlled ally!
  private createShadowClone(duration: number, x: number, y: number) {
    this.addKillFeedMessage('👥 SHADOW CLONE! Fight alongside your double!', '#8b008b', 3000)

    // Create clone visual (darker player)
    const graphics = this.make.graphics({ x: 0, y: 0 }, false)
    graphics.fillStyle(0x8b008b, 0.8)
    graphics.fillCircle(16, 16, 16)
    graphics.lineStyle(2, 0xff00ff, 1)
    graphics.strokeCircle(16, 16, 16)
    graphics.generateTexture('shadow_clone', 32, 32)
    graphics.destroy()

    this.shadowClone = this.add.sprite(x + 50, y, 'shadow_clone').setDepth(100)

    // Clone shoots at enemies automatically
    this.shadowCloneTimer = this.time.addEvent({
      delay: 300,
      callback: () => this.shadowCloneAttack(),
      callbackScope: this,
      repeat: Math.floor(duration / 300) - 1
    })
  }

  private shadowCloneAttack() {
    if (!this.shadowClone) return

    // Find closest enemy
    let closestEnemy: any = null
    let closestDist = Infinity

    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.active) {
        const dist = Phaser.Math.Distance.Between(this.shadowClone!.x, this.shadowClone!.y, enemy.x, enemy.y)
        if (dist < closestDist && dist < 600) {
          closestDist = dist
          closestEnemy = enemy
        }
      }
    })

    // Also check bosses
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.active) {
        const dist = Phaser.Math.Distance.Between(this.shadowClone!.x, this.shadowClone!.y, boss.x, boss.y)
        if (dist < closestDist && dist < 600) {
          closestDist = dist
          closestEnemy = boss
        }
      }
    })

    if (!closestEnemy) return

    // Move clone toward player position
    const toPlayer = Phaser.Math.Angle.Between(this.shadowClone.x, this.shadowClone.y, this.player.x, this.player.y)
    this.shadowClone.x += Math.cos(toPlayer) * 2
    this.shadowClone.y += Math.sin(toPlayer) * 2

    // Shoot at enemy
    const angle = Phaser.Math.Angle.Between(this.shadowClone.x, this.shadowClone.y, closestEnemy.x, closestEnemy.y)
    const damage = Math.floor(this.player.getCurrentDamage() * 0.5)

    // Visual bullet
    const bullet = this.add.circle(this.shadowClone.x, this.shadowClone.y, 5, 0xff00ff).setDepth(2000)
    this.tweens.add({
      targets: bullet,
      x: closestEnemy.x,
      y: closestEnemy.y,
      duration: 150,
      onComplete: () => {
        bullet.destroy()
        if (closestEnemy.active) {
          closestEnemy.takeDamage(damage)
          this.visualEffects.showDamageNumber(closestEnemy.x, closestEnemy.y, damage, false)
          if (closestEnemy.isDead && closestEnemy.isDead()) {
            this.handleEnemyDeath(closestEnemy)
          }
        }
      }
    })

    // Rotate clone to face enemy
    this.shadowClone.setRotation(angle + Math.PI / 2)
  }

  private destroyShadowClone() {
    if (this.shadowClone) {
      // Fade out effect
      this.tweens.add({
        targets: this.shadowClone,
        alpha: 0,
        scale: 0.5,
        duration: 500,
        onComplete: () => {
          this.shadowClone?.destroy()
          this.shadowClone = null
        }
      })
    }
    if (this.shadowCloneTimer) {
      this.shadowCloneTimer.destroy()
      this.shadowCloneTimer = null
    }
  }

  private timeStopOverlay: Phaser.GameObjects.Rectangle | null = null

  // TIME STOP: Freeze everything except the player!
  private activateTimeStop(duration: number) {
    this.addKillFeedMessage('⏱️ TIME STOP! The world stands still!', '#ffffff', 3000)

    // Visual overlay
    this.timeStopOverlay = this.add.rectangle(
      this.cameras.main.scrollX + this.cameras.main.width / 2,
      this.cameras.main.scrollY + this.cameras.main.height / 2,
      this.cameras.main.width * 2,
      this.cameras.main.height * 2,
      0xffffff, 0.1
    ).setDepth(4000).setScrollFactor(0)

    // Freeze all enemies completely
    this.enemies.children.entries.forEach((enemy: any) => {
      if (enemy.body) {
        enemy.body.velocity.x = 0
        enemy.body.velocity.y = 0
        enemy.setTint(0x888888)
      }
    })

    // Freeze bosses too
    this.bosses.children.entries.forEach((boss: any) => {
      if (boss.body) {
        boss.body.velocity.x = 0
        boss.body.velocity.y = 0
        boss.setTint(0x888888)
      }
    })

    // Player still moves at normal speed!
    this.time.timeScale = 1.0
  }

  private deactivateTimeStop() {
    if (this.timeStopOverlay) {
      this.timeStopOverlay.destroy()
      this.timeStopOverlay = null
    }

    // Unfreeze enemies
    this.enemies.children.entries.forEach((enemy: any) => {
      enemy.clearTint()
    })

    this.bosses.children.entries.forEach((boss: any) => {
      boss.clearTint()
    })
  }

  private createCasinoZones() {
    const locations = [
      { x: 800, y: 600 },
      { x: 2400, y: 600 },
      { x: 1600, y: 1800 },
    ]

    locations.forEach(loc => {
      const zone = this.add.rectangle(loc.x, loc.y, 200, 200, 0xf39c12, 0.3)
      const text = this.add.text(loc.x, loc.y - 120, '🎰 CASINO (E)', {
        fontSize: '24px',
        color: '#f39c12',
        fontStyle: 'bold',
      }).setOrigin(0.5)

      this.physics.add.existing(zone)
      this.casinoZones.push({ zone, text, location: loc })
    })
  }

  private checkCasinoInteraction() {
    for (const casino of this.casinoZones) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        casino.location.x,
        casino.location.y
      )

      if (dist < 150 && Phaser.Input.Keyboard.JustDown(this.wasd.E)) {
        this.casinoUI.open()
      }
    }
  }

  private toggleSkillTree() {
    if (this.skillTreeUI) {
      this.closeSkillTree()
    } else {
      this.openSkillTree()
    }
  }

  private openSkillTree() {
    if (this.skillTreeUI) return

    this.physics.pause()

    // FIX V11++: Sync skillTree skillPoints with player skillPoints!
    this.player.skillTree.setSkillPoints(this.player.skillPoints)

    // FIX V6: Use actual screen dimensions!
    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const centerX = screenWidth / 2
    const centerY = screenHeight / 2

    // Modern UI: Dark overlay with reduced opacity
    const overlay = this.add.rectangle(
      centerX,
      centerY,
      screenWidth * 2,
      screenHeight * 2,
      0x000000,
      0.7 // Reduced opacity
    ).setScrollFactor(0).setDepth(8000).setAlpha(0)

    // Modern panel with depth
    const panelWidth = Math.min(800, screenWidth * 0.85)
    const panelHeight = Math.min(650, screenHeight * 0.8)

    // Shadow layers
    const shadow1 = this.add.rectangle(centerX + 8, centerY + 8, panelWidth, panelHeight, 0x000000, 0.3)
      .setScrollFactor(0).setDepth(8001).setAlpha(0)
    const shadow2 = this.add.rectangle(centerX + 4, centerY + 4, panelWidth, panelHeight, 0x000000, 0.2)
      .setScrollFactor(0).setDepth(8001).setAlpha(0)

    // Main panel with border
    const mainPanel = this.add.rectangle(centerX, centerY, panelWidth, panelHeight, 0x1a1a2e, 0.95)
      .setScrollFactor(0).setDepth(8001)
      .setStrokeStyle(3, 0x9b59b6, 1) // Purple border for skill tree
      .setAlpha(0)

    // Smooth fade-in animation
    this.tweens.add({
      targets: [overlay, shadow1, shadow2, mainPanel],
      alpha: 1,
      duration: 200,
      ease: 'Power2'
    })

    // Store all UI elements for cleanup
    const uiElements: any[] = [overlay, shadow1, shadow2, mainPanel]

    // Title with animation
    const title = this.add.text(centerX, centerY - (panelHeight / 2) + 50, '⚡ SKILL TREE ⚡', {
      fontSize: '38px',
      color: '#9b59b6',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9002).setAlpha(0)
    title.disableInteractive()

    this.tweens.add({
      targets: title,
      alpha: 1,
      y: title.y - 10,
      duration: 300,
      ease: 'Back.easeOut'
    })

    // Points display with background
    const pointsBg = this.add.rectangle(centerX, centerY - (panelHeight / 2) + 110, 220, 38, 0xf39c12, 0.9)
      .setScrollFactor(0).setDepth(9001)
      .setStrokeStyle(2, 0xf1c40f, 1)
      .setAlpha(0)

    const pointsText = this.add.text(centerX, centerY - (panelHeight / 2) + 110, `⚡ Points: ${this.player.skillPoints}`, {
      fontSize: '20px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9002).setAlpha(0)
    pointsText.disableInteractive()

    this.tweens.add({
      targets: [pointsBg, pointsText],
      alpha: 1,
      duration: 300,
      delay: 100,
      ease: 'Power2'
    })

    // Close button
    const closeBtnX = centerX + (panelWidth / 2) - 40
    const closeBtnY = centerY - (panelHeight / 2) + 40
    const closeBtn = this.add.rectangle(closeBtnX, closeBtnY, 50, 50, 0xe74c3c, 0.9)
      .setScrollFactor(0).setDepth(9003)
      .setStrokeStyle(2, 0xc0392b, 1)
      .setAlpha(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        closeBtn.setFillStyle(0xc0392b, 1)
        this.tweens.add({
          targets: closeBtn,
          angle: 90,
          duration: 200
        })
      })
      .on('pointerout', () => {
        closeBtn.setFillStyle(0xe74c3c, 0.9)
        this.tweens.add({
          targets: closeBtn,
          angle: 0,
          duration: 200
        })
      })
      .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
        event.stopPropagation()
        this.closeSkillTree()
      })

    const closeBtnText = this.add.text(closeBtnX, closeBtnY, '✕', {
      fontSize: '32px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9004).setAlpha(0)
    closeBtnText.disableInteractive()

    this.tweens.add({
      targets: [closeBtn, closeBtnText],
      alpha: 1,
      duration: 250,
      delay: 200,
      ease: 'Power2'
    })

    uiElements.push(title, pointsBg, pointsText, closeBtn, closeBtnText)

    // Skills grid - SCROLLABLE with modern cards
    const skills = this.player.skillTree.getAllSkills()
    const startY = centerY - (panelHeight / 2) + 170
    const gap = 52 // Card spacing
    this.skillTreeScrollOffset = 0
    this.skillTreeSkillElements = []

    // Scroll hint with animation
    const scrollHint = this.add.text(centerX, centerY + (panelHeight / 2) - 25, '🖱️ Scroll with Mouse Wheel', {
      fontSize: '13px',
      color: '#7f8c8d',
      fontStyle: 'italic',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9002).setAlpha(0)
    scrollHint.disableInteractive()

    this.tweens.add({
      targets: scrollHint,
      alpha: 0.7,
      duration: 500,
      delay: 400,
      ease: 'Power2',
      yoyo: true,
      repeat: -1
    })

    uiElements.push(scrollHint)

    // Mouse wheel scroll with smooth scrolling
    this.input.on('wheel', (pointer: any, gameObjects: any[], deltaX: number, deltaY: number) => {
      if (this.skillTreeUI) {
        this.skillTreeScrollOffset += deltaY * 0.25
        const maxScroll = Math.max(0, skills.length * gap - (panelHeight - 320))
        this.skillTreeScrollOffset = Phaser.Math.Clamp(this.skillTreeScrollOffset, 0, maxScroll)

        // Update element positions with visibility clipping
        const visibleTop = centerY - (panelHeight / 2) + 150
        const visibleBottom = centerY + (panelHeight / 2) - 70

        this.skillTreeSkillElements.forEach((el, idx) => {
          const baseY = startY + Math.floor(idx / 6) * gap // 6 elements per skill (shadow, bg, text, level, btn, label)
          const newY = baseY - this.skillTreeScrollOffset
          el.setY(newY)

          // Clean clipping - just card height now (no more description text)
          const cardHalfHeight = 23 // Half of 46px card height
          const isVisible = (newY + cardHalfHeight >= visibleTop) && (newY - cardHalfHeight <= visibleBottom)
          el.setVisible(isVisible)
        })
      }
    })

    skills.forEach((skillData, index) => {
      const skill = skillData.skill
      const level = skillData.level

      const y = startY + index * gap
      const hasPoints = this.player.skillPoints > 0
      const notMaxed = level < skill.maxLevel
      const canUpgrade = hasPoints && notMaxed

      // Modern card with shadow
      const cardShadow = this.add.rectangle(centerX, y + 2, 680, 46, 0x000000, 0.3)
        .setScrollFactor(0).setDepth(9001).setAlpha(0)

      // Card background with gradient effect
      const bgColor = canUpgrade ? 0x8e44ad : 0x2c3e50
      const skillBg = this.add.rectangle(centerX, y, 680, 46, bgColor, 0.95)
        .setScrollFactor(0).setDepth(9001)
        .setStrokeStyle(2, canUpgrade ? 0x9b59b6 : 0x34495e, 0.8)
        .setAlpha(0)

      // Fade in animation
      this.tweens.add({
        targets: [cardShadow, skillBg],
        alpha: 1,
        duration: 200,
        delay: 300 + (index * 25),
        ease: 'Power2'
      })

      // Icon and name - centered vertically now (no description below)
      const skillText = this.add.text(centerX - 320, y, `${skill.icon} ${skill.name}`, {
        fontSize: '15px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(9004).setAlpha(0)
      skillText.disableInteractive()

      // Level pill
      const levelText = this.add.text(centerX - 70, y, `${level}/${skill.maxLevel}`, {
        fontSize: '13px',
        color: level === skill.maxLevel ? '#f1c40f' : '#ecf0f1',
        fontStyle: 'bold',
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(9004).setAlpha(0)
      levelText.disableInteractive()

      // Upgrade button with modern style
      const buttonColor = canUpgrade ? 0x27ae60 : (level === skill.maxLevel ? 0x7f8c8d : 0x95a5a6)
      const upgradeBtn = this.add.rectangle(centerX + 280, y, 100, 34, buttonColor, canUpgrade ? 0.9 : 0.5)
        .setScrollFactor(0).setDepth(9003)
        .setStrokeStyle(2, canUpgrade ? 0x2ecc71 : 0x7f8c8d, 1)
        .setAlpha(0)

      const buttonText = canUpgrade ? '⚡ UPGRADE' : (level === skill.maxLevel ? 'MAXED' : 'LOCKED')
      const upgradeLabel = this.add.text(centerX + 280, y, buttonText, {
        fontSize: '11px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(9004).setAlpha(0)
      upgradeLabel.disableInteractive()

      // Fade in text and button
      this.tweens.add({
        targets: [skillText, levelText, upgradeBtn, upgradeLabel],
        alpha: 1,
        duration: 200,
        delay: 320 + (index * 25),
        ease: 'Power2'
      })

      // Create hover tooltip for description
      let tooltip: any = null

      uiElements.push(cardShadow, skillBg, skillText, levelText, upgradeBtn, upgradeLabel)
      this.skillTreeSkillElements.push(cardShadow, skillBg, skillText, levelText, upgradeBtn, upgradeLabel)

      // Add hover tooltip to card background
      skillBg.setInteractive()
        .on('pointerover', (pointer: any) => {
          // Show tooltip with description
          // Use pointer Y position (screen coordinates) instead of card Y (world coordinates)
          const tooltipX = centerX + 350
          const tooltipHeight = 60
          const screenHeight = this.scale.height

          // Use mouse Y position and clamp to screen
          let tooltipY = pointer.y
          if (tooltipY - tooltipHeight / 2 < 10) {
            tooltipY = 10 + tooltipHeight / 2
          } else if (tooltipY + tooltipHeight / 2 > screenHeight - 10) {
            tooltipY = screenHeight - 10 - tooltipHeight / 2
          }

          const tooltipBg = this.add.rectangle(tooltipX, tooltipY, 280, tooltipHeight, 0x1a1a2e, 0.95)
            .setScrollFactor(0).setDepth(15000)
            .setStrokeStyle(2, 0x9b59b6, 1)

          const tooltipText = this.add.text(tooltipX, tooltipY, skill.description, {
            fontSize: '12px',
            color: '#ecf0f1',
            align: 'center',
            wordWrap: { width: 260 }
          }).setOrigin(0.5).setScrollFactor(0).setDepth(15001)
          tooltipText.disableInteractive()

          tooltip = { bg: tooltipBg, text: tooltipText }
          uiElements.push(tooltipBg, tooltipText)
        })
        .on('pointerout', () => {
          // Hide and destroy tooltip
          if (tooltip) {
            tooltip.bg.destroy()
            tooltip.text.destroy()
            tooltip = null
          }
        })

      // Modern hover effects for clickable buttons
      if (canUpgrade) {
        upgradeBtn.setInteractive({ useHandCursor: true })
          .on('pointerover', () => {
            upgradeBtn.setFillStyle(0x2ecc71, 1)
            this.tweens.add({
              targets: upgradeBtn,
              scaleX: 1.05,
              scaleY: 1.1,
              duration: 150,
              ease: 'Power2'
            })
          })
          .on('pointerout', () => {
            upgradeBtn.setFillStyle(0x27ae60, 0.9)
            this.tweens.add({
              targets: upgradeBtn,
              scaleX: 1,
              scaleY: 1,
              duration: 150,
              ease: 'Power2'
            })
          })
          .on('pointerdown', (pointer: any, x: number, y: number, event: any) => {
            event.stopPropagation()
            // Pulse animation on upgrade
            this.tweens.add({
              targets: [upgradeBtn, skillBg],
              scaleX: 0.95,
              scaleY: 0.95,
              duration: 100,
              yoyo: true,
              ease: 'Power2'
            })
            // Try to upgrade
            if (this.player.skillTree.upgradeSkill(skill.id)) {
              this.player.skillPoints = this.player.skillTree.getSkillPoints()
              this.player.applySkillBonuses()
              this.closeSkillTree()
              this.openSkillTree() // Refresh
            }
          })
      }
    })

    // Store ALL elements for cleanup (no container!)
    this.skillTreeUI = { elements: uiElements }
  }

  private closeSkillTree() {
    if (!this.skillTreeUI) return

    // FIX V6: Destroy all independent elements
    this.skillTreeUI.elements.forEach((el: any) => el.destroy())
    this.skillTreeUI = null

    // FIX V7: Defer physics resume to avoid race conditions
    this.time.delayedCall(50, () => {
      this.physics.resume()
    })
  }

  private updateUI() {
    const combo = this.comboSystem.getCombo()
    const bestCombo = this.comboSystem.getBestCombo()

    const stats = {
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      ammo: this.player.currentAmmo,
      maxAmmo: this.player.maxAmmo,
      money: this.player.money,
      xp: this.player.xp,
      level: this.player.level,
      weapon: this.player.getCurrentWeaponName(),
      skillPoints: this.player.skillPoints,
      combo,
      bestCombo,
    }

    // DotSlayer floor system!
    const floorNum = this.floorManager.getCurrentFloorNumber()
    const floor = this.floorManager.getCurrentFloor()
    let floorType = 'Standard Floor'

    if (floor.specialModifier === 'boss_floor') {
      floorType = 'BOSS FLOOR'
    } else if (floor.specialModifier === 'elite_floor') {
      floorType = 'Elite Floor'
    } else if (floor.specialModifier === 'treasure_floor') {
      floorType = 'Treasure Floor'
    }

    // Adjust floor display for special modes
    let displayFloor = floorNum
    let missionTitle = `FLOOR ${floorNum} - ${floorType}`
    let missionObjective = 'Clear all enemies to proceed'
    let missionProgress = `${this.enemiesKilled} / ${this.totalEnemies} enemies`

    if (this.isEndlessMode) {
      displayFloor = endlessMode.getCurrentFloor()
      missionTitle = `ENDLESS FLOOR ${displayFloor}`
      missionObjective = 'Survive and climb!'
      missionProgress = `${this.enemiesKilled} / ${this.totalEnemies} enemies`
    }

    if (this.activeChallengeMode) {
      const mode = this.activeChallengeMode
      if (mode.settings.bossesOnly) {
        missionTitle = `${mode.icon} ${mode.name}`
        missionObjective = `Boss ${this.bossRushBossIndex + 1} of 15`
        missionProgress = `${challengeModes.getCurrentBossesDefeated()} bosses defeated`
      } else if (mode.settings.enemySpawnContinuous) {
        missionTitle = `${mode.icon} ${mode.name}`
        missionObjective = 'Survive as long as possible!'
        missionProgress = `${challengeModes.getCurrentKills()} kills`
      } else if (mode.settings.timeLimit) {
        const remaining = Math.max(0, this.challengeTimeRemaining)
        const mins = Math.floor(remaining / 60000)
        const secs = Math.floor((remaining % 60000) / 1000)
        missionTitle = `${mode.icon} ${mode.name}`
        missionObjective = `${mins}:${secs.toString().padStart(2, '0')} remaining`
        missionProgress = `Floor ${floorNum} / ${mode.settings.floorCount || 50}`
      } else {
        missionTitle = `${mode.icon} ${mode.name} - Floor ${floorNum}`
      }
    }

    const mission = {
      title: missionTitle,
      objective: missionObjective,
      progress: missionProgress,
    }

    this.emitGameEvent('statsUpdate', stats)
    this.emitGameEvent('missionUpdate', mission)

    // Dispatch weapon mastery info periodically
    try {
      const weaponName = this.player.getCurrentWeaponName()
      const mastery = weaponMastery.getBonus(weaponName)
      this.emitGameEvent('weaponMastery', {
        weapon: weaponName,
        rank: mastery.rank.name,
        rankIcon: mastery.rank.icon,
        rankColor: mastery.rank.color,
        kills: mastery.kills,
        nextRank: mastery.nextRank?.name || 'MAX',
        killsToNext: mastery.killsToNextRank,
        damageMult: mastery.damageMult,
        fireRateMult: mastery.fireRateMult
      })
    } catch (e) { /* ignore */ }
  }

  private emitGameEvent(type: string, data: any) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gameEvent', {
        detail: { type, data }
      }))
    }
  }

  private emitMessage(text: string, type: 'success' | 'warning' | 'danger') {
    this.emitGameEvent('message', { text, type })
  }

  // FIX V6: Big popup notification for important events!
  private showBigPopup(text: string, color: string) {
    const popup = this.add.text(
      this.scale.width / 2,
      this.scale.height / 2,
      text,
      {
        fontSize: '48px',
        color: color,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setScrollFactor(0).setDepth(15000)

    // Scale up and fade out
    this.tweens.add({
      targets: popup,
      scale: 1.5,
      alpha: 0,
      duration: 1500,
      ease: 'Cubic.easeOut',
      onComplete: () => popup.destroy()
    })
  }

  // Show unified game over screen with modern dark UI
  private async showLeaderboardPrompt(victory: boolean) {
    // Mark save as dead if playing from a save slot
    if (this.currentSaveSlot !== null && this.saveOwnerId) {
      await this.saveManager.markSaveDead(this.saveOwnerId, this.currentSaveSlot)
    }

    const screenWidth = this.scale.width
    const screenHeight = this.scale.height
    const centerX = screenWidth / 2
    const centerY = screenHeight / 2

    // Calculate score and time
    const score = this.runStats.totalMoney + this.runStats.totalKills * 100 + this.runStats.stagesCompleted * 1000
    const runTime = Math.floor((Date.now() - this.runStats.startTime) / 1000)
    const minutes = Math.floor(runTime / 60)
    const seconds = runTime % 60
    const timePlayed = runTime

    // Screen shake on death
    if (!victory) {
      this.cameras.main.shake(500, 0.02)
    }

    // Brief delay for dramatic effect
    await new Promise(resolve => this.time.delayedCall(victory ? 200 : 600, resolve))

    // Create container for all game over UI (easy cleanup)
    const gameOverContainer = this.add.container(0, 0).setDepth(25000).setScrollFactor(0)

    // Full screen dark overlay
    const overlay = this.add.rectangle(centerX, centerY, screenWidth, screenHeight, 0x000000, 0.92)
    gameOverContainer.add(overlay)

    // Accent color based on victory/defeat
    const accentColor = victory ? 0x2ecc71 : 0xe74c3c
    const accentHex = victory ? '#2ecc71' : '#e74c3c'
    const accentGlow = victory ? 0x27ae60 : 0xc0392b

    // Decorative top accent line
    const topLine = this.add.rectangle(centerX, 3, screenWidth, 6, accentColor)
    gameOverContainer.add(topLine)

    // Main panel
    const panelWidth = Math.min(520, screenWidth - 40)
    const panelHeight = Math.min(520, screenHeight - 60)

    // Panel outer glow
    const outerGlow = this.add.rectangle(centerX, centerY, panelWidth + 8, panelHeight + 8, accentGlow, 0.15)
    gameOverContainer.add(outerGlow)

    // Panel background
    const panel = this.add.rectangle(centerX, centerY, panelWidth, panelHeight, 0x0d1117)
      .setStrokeStyle(2, accentColor, 0.8)
    gameOverContainer.add(panel)

    // Inner panel
    const innerPanel = this.add.rectangle(centerX, centerY, panelWidth - 6, panelHeight - 6, 0x161b22)
    gameOverContainer.add(innerPanel)

    // --- TITLE ---
    const titleIcon = victory ? '🏆' : '💀'
    const titleText = victory ? 'VICTORY' : 'GAME OVER'

    const title = this.add.text(centerX, centerY - panelHeight/2 + 50, `${titleIcon} ${titleText}`, {
      fontSize: '42px',
      color: accentHex,
      fontFamily: 'Arial Black, sans-serif',
      stroke: '#000000',
      strokeThickness: 6
    }).setOrigin(0.5)
    gameOverContainer.add(title)

    // Guests: explain why this run isn't on the leaderboard and how to fix that
    if (!this.currentUserId) {
      const upsell = this.add.text(centerX, centerY + panelHeight / 2 + 18,
        'Guest run: not on the leaderboard. Tap here to sign in and save to the cloud.', {
          fontSize: screenWidth < 500 ? '12px' : '14px',
          color: '#00d9ff',
          fontFamily: 'Arial, sans-serif',
          align: 'center',
          wordWrap: { width: Math.min(520, screenWidth - 30) },
        }).setOrigin(0.5).setInteractive({ useHandCursor: true })
      upsell.on('pointerdown', () => { window.location.href = '/login' })
      gameOverContainer.add(upsell)
    }

    // Pulsing title glow
    this.tweens.add({
      targets: title,
      scale: { from: 1, to: 1.03 },
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    })

    // --- SCORE ---
    const scoreDisplay = this.add.text(centerX, centerY - panelHeight/2 + 100, `SCORE: $${score.toLocaleString()}`, {
      fontSize: '28px',
      color: '#ffd700',
      fontFamily: 'Arial, sans-serif',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3
    }).setOrigin(0.5)
    gameOverContainer.add(scoreDisplay)

    // --- STATS GRID ---
    const statsStartY = centerY - panelHeight/2 + 150
    const stats = [
      { icon: '⏱️', label: 'Time', value: `${minutes}:${seconds.toString().padStart(2, '0')}`, color: '#3498db' },
      { icon: '🎯', label: 'Kills', value: this.runStats.totalKills.toLocaleString(), color: '#e74c3c' },
      { icon: '👑', label: 'Bosses', value: this.runStats.bossesKilled.toString(), color: '#f39c12' },
      { icon: '🔥', label: 'Combo', value: `${this.runStats.highestCombo}x`, color: '#e67e22' },
      { icon: '📊', label: 'Floors cleared', value: `${this.runStats.stagesCompleted}/150`, color: '#9b59b6' },
      { icon: '⚔️', label: 'Level', value: this.player.level.toString(), color: '#1abc9c' },
    ]

    const cardW = 130
    const cardH = 48
    stats.forEach((stat, i) => {
      const col = i % 3
      const row = Math.floor(i / 3)
      const x = centerX - cardW - 10 + col * (cardW + 10)
      const y = statsStartY + row * (cardH + 8)

      const cardBg = this.add.rectangle(x, y, cardW, cardH, 0x21262d)
        .setStrokeStyle(1, 0x30363d)
      gameOverContainer.add(cardBg)

      // Label
      const label = this.add.text(x, y - 10, stat.label.toUpperCase(), {
        fontSize: '10px',
        color: '#6e7681',
        fontFamily: 'Arial, sans-serif'
      }).setOrigin(0.5)
      gameOverContainer.add(label)

      // Value
      const statText = this.add.text(x, y + 8, `${stat.icon} ${stat.value}`, {
        fontSize: '16px',
        color: stat.color,
        fontFamily: 'Arial, sans-serif',
        fontStyle: 'bold'
      }).setOrigin(0.5)
      gameOverContainer.add(statText)
    })

    // --- DIVIDER ---
    const dividerY = statsStartY + 2 * (cardH + 8) + 20
    const divider = this.add.rectangle(centerX, dividerY, panelWidth - 80, 1, 0x30363d)
    gameOverContainer.add(divider)

    // --- ACTION BUTTONS ---
    const btnStartY = dividerY + 40
    const btnWidth = 220
    const btnHeight = 54

    // Play Again button (primary - big and green)
    const playBtnY = btnStartY
    const playAgainBg = this.add.rectangle(centerX, playBtnY, btnWidth, btnHeight, 0x238636)
      .setStrokeStyle(2, 0x2ea043)
      .setInteractive({ useHandCursor: true })
    gameOverContainer.add(playAgainBg)

    // Button glow
    const playGlow = this.add.rectangle(centerX, playBtnY, btnWidth + 6, btnHeight + 6, 0x238636, 0.2)
    gameOverContainer.add(playGlow)
    // Re-add button on top of glow
    gameOverContainer.bringToTop(playAgainBg)

    const playAgainText = this.add.text(centerX, playBtnY, '🎮  PLAY AGAIN', {
      fontSize: '20px',
      color: '#ffffff',
      fontFamily: 'Arial, sans-serif',
      fontStyle: 'bold'
    }).setOrigin(0.5)
    gameOverContainer.add(playAgainText)

    // Pulsing glow on play button
    this.tweens.add({
      targets: playGlow,
      alpha: { from: 0.2, to: 0.5 },
      scale: { from: 1, to: 1.05 },
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    })

    playAgainBg.on('pointerover', () => {
      playAgainBg.setFillStyle(0x2ea043)
      this.tweens.add({ targets: [playAgainBg, playAgainText], scale: 1.05, duration: 100 })
    })
    playAgainBg.on('pointerout', () => {
      playAgainBg.setFillStyle(0x238636)
      this.tweens.add({ targets: [playAgainBg, playAgainText], scale: 1, duration: 100 })
    })
    playAgainBg.on('pointerdown', () => {
      gameOverContainer.destroy()
      this.scene.restart()
    })

    // Main Menu button (secondary)
    const menuBtnY = playBtnY + 65
    const menuBg = this.add.rectangle(centerX, menuBtnY, btnWidth, btnHeight - 6, 0x21262d)
      .setStrokeStyle(1, 0x30363d)
      .setInteractive({ useHandCursor: true })
    gameOverContainer.add(menuBg)

    const menuText = this.add.text(centerX, menuBtnY, '🏠  MAIN MENU', {
      fontSize: '17px',
      color: '#8b949e',
      fontFamily: 'Arial, sans-serif',
      fontStyle: 'bold'
    }).setOrigin(0.5)
    gameOverContainer.add(menuText)

    menuBg.on('pointerover', () => {
      menuBg.setFillStyle(0x30363d)
      menuBg.setStrokeStyle(1, 0x484f58)
      menuText.setColor('#ffffff')
      this.tweens.add({ targets: [menuBg, menuText], scale: 1.03, duration: 100 })
    })
    menuBg.on('pointerout', () => {
      menuBg.setFillStyle(0x21262d)
      menuBg.setStrokeStyle(1, 0x30363d)
      menuText.setColor('#8b949e')
      this.tweens.add({ targets: [menuBg, menuText], scale: 1, duration: 100 })
    })
    menuBg.on('pointerdown', () => {
      gameOverContainer.destroy()
      this.scene.start('MenuScene')
    })

    // --- SHARE SECTION ---
    const shareY = menuBtnY + 55
    const shareLabel = this.add.text(centerX, shareY, '— SHARE —', {
      fontSize: '11px',
      color: '#484f58',
      fontFamily: 'Arial, sans-serif'
    }).setOrigin(0.5)
    gameOverContainer.add(shareLabel)

    const shareMessage = victory
      ? `🏆 Victory in DotSlayer! Floor ${this.runStats.stagesCompleted} | $${score.toLocaleString()}`
      : `💀 Cleared ${this.runStats.stagesCompleted} floors in DotSlayer |$${score.toLocaleString()}`
    const shareUrl = 'https://www.dotslayer.live'

    const shareBtnSize = 36
    const shareSpacing = 50
    const shareBtnY = shareY + 28

    // Twitter/X
    const twitterBg = this.add.rectangle(centerX - shareSpacing, shareBtnY, shareBtnSize, shareBtnSize, 0x1a1a2e)
      .setStrokeStyle(1, 0x1da1f2)
      .setInteractive({ useHandCursor: true })
    gameOverContainer.add(twitterBg)
    const twitterIcon = this.add.text(centerX - shareSpacing, shareBtnY, '𝕏', {
      fontSize: '16px', color: '#1da1f2', fontStyle: 'bold'
    }).setOrigin(0.5)
    gameOverContainer.add(twitterIcon)

    twitterBg.on('pointerover', () => { twitterBg.setFillStyle(0x1da1f2); twitterIcon.setColor('#ffffff') })
    twitterBg.on('pointerout', () => { twitterBg.setFillStyle(0x1a1a2e); twitterIcon.setColor('#1da1f2') })
    twitterBg.on('pointerdown', () => {
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage + '\n' + shareUrl)}`, '_blank')
    })

    // Reddit
    const redditBg = this.add.rectangle(centerX, shareBtnY, shareBtnSize, shareBtnSize, 0x1a1a2e)
      .setStrokeStyle(1, 0xff4500)
      .setInteractive({ useHandCursor: true })
    gameOverContainer.add(redditBg)
    const redditIcon = this.add.text(centerX, shareBtnY, 'r/', {
      fontSize: '13px', color: '#ff4500', fontStyle: 'bold'
    }).setOrigin(0.5)
    gameOverContainer.add(redditIcon)

    redditBg.on('pointerover', () => { redditBg.setFillStyle(0xff4500); redditIcon.setColor('#ffffff') })
    redditBg.on('pointerout', () => { redditBg.setFillStyle(0x1a1a2e); redditIcon.setColor('#ff4500') })
    redditBg.on('pointerdown', () => {
      window.open(`https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(shareMessage)}`, '_blank')
    })

    // Copy
    const copyBg = this.add.rectangle(centerX + shareSpacing, shareBtnY, shareBtnSize, shareBtnSize, 0x1a1a2e)
      .setStrokeStyle(1, 0x6e7681)
      .setInteractive({ useHandCursor: true })
    gameOverContainer.add(copyBg)
    const copyIcon = this.add.text(centerX + shareSpacing, shareBtnY, '📋', {
      fontSize: '14px'
    }).setOrigin(0.5)
    gameOverContainer.add(copyIcon)

    copyBg.on('pointerover', () => { copyBg.setFillStyle(0x6e7681); copyIcon.setText('📋') })
    copyBg.on('pointerout', () => copyBg.setFillStyle(0x1a1a2e))
    copyBg.on('pointerdown', () => {
      navigator.clipboard.writeText(`${shareMessage}\n${shareUrl}`)
      copyIcon.setText('✓')
      copyBg.setFillStyle(0x238636)
      copyBg.setStrokeStyle(1, 0x2ea043)
      this.time.delayedCall(1500, () => {
        copyIcon.setText('📋')
        copyBg.setFillStyle(0x1a1a2e)
        copyBg.setStrokeStyle(1, 0x6e7681)
      })
    })

    // Submit score to leaderboard in background (signed-in players only;
    // guests and signed-out sessions never write to Supabase)
    if (this.currentUserId) {
      this.leaderboardService.submitScore(
        this.currentUserId,
        this.currentPlayerName || 'Player',
        score,
        this.runStats.stagesCompleted,
        this.runStats.totalKills,
        timePlayed
      ).catch(err => console.error('Leaderboard submit error:', err))
    }

    // Sync stats to Supabase if logged in
    if (this.currentUserId) {
      const runStatsForSync: RunStats = {
        kills: this.runStats.totalKills,
        damageDealt: this.runStats.damageDealt || 0,
        goldEarned: this.runStats.totalMoney,
        goldSpent: this.runStats.goldSpent || 0,
        floorsCompleted: this.runStats.stagesCompleted,
        bossesKilled: this.runStats.bossesKilled,
        eliteKills: this.runStats.eliteEnemiesKilled || 0,
        criticalHits: this.runStats.criticalHits || 0,
        itemsCollected: this.itemsCollectedThisRun,
        legendariesCollected: this.legendariesCollectedThisRun,
        weaponsSwitched: this.runStats.weaponsSwitched || 0,
        shopUpgrades: this.runStats.shopUpgradesBought || 0,
        highestCombo: this.runStats.highestCombo,
        score: score,
        playTime: timePlayed,
        floorsWithoutDamage: this.runStats.floorsWithoutDamage || 0,
        wasVictory: victory
      }
      slayerStatsService.recordRunEnd(this.currentUserId, runStatsForSync).catch(err => {
        console.error('Failed to sync run stats:', err)
      })
    }

    // --- ENTRANCE ANIMATION ---
    // Start with panel scaled down and faded
    gameOverContainer.setAlpha(0)
    gameOverContainer.setScale(0.9)
    this.tweens.add({
      targets: gameOverContainer,
      alpha: 1,
      scale: 1,
      duration: 400,
      ease: 'Back.easeOut'
    })

    // Flash screen with accent color
    const r = (accentColor >> 16) & 0xff
    const g = (accentColor >> 8) & 0xff
    const b = accentColor & 0xff
    this.cameras.main.flash(200, r, g, b, true)
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: TUTORIAL SYSTEM
  // ═══════════════════════════════════════════════════════════════
  // ═══════════════════════════════════════════════════════════════
  // INPUT ACTIONS (shared by the keyboard and the touch buttons)
  // ═══════════════════════════════════════════════════════════════
  private lastTouchBlock: TouchBlockState | null = null
  /** Last touch facing as a unit vector, so the player keeps facing that way while moving. */
  private lastTouchDir: { x: number; y: number } | null = null

  private canAct(): boolean {
    return !this.skillTreeUI && !this.shopUI.isShopOpen() && !this.casinoUI.isOpen
  }

  private handleReload() {
    if (!this.canAct()) return
    this.player.reload()
    // NEXUS UPDATE: Tutorial step 3
    if (this.tutorialActive && this.tutorialStep === 3) this.advanceTutorial()
    // NEXUS UPDATE: Artifact on-reload trigger
    const rEffect = this.player.onReloadArtifact()
    if (rEffect) this.executeArtifactEffect(rEffect, this.player.x, this.player.y)
  }

  private handleDash() {
    if (!this.canAct() || !this.player.canDash()) return
    if (touchInput.active) {
      // Touch: dash where the left stick points, else where the player is aiming
      const mx = touchInput.moveX, my = touchInput.moveY
      const prevAim = this.player.aimTarget
      if (mx !== 0 || my !== 0) this.player.aimTarget = { x: this.player.x + mx * 100, y: this.player.y + my * 100 }
      this.player.performDash()
      this.player.aimTarget = prevAim
      return
    }
    this.player.performDash()
  }

  private handleShopKey() {
    this.shopUI.toggle()
    if (this.tutorialActive && this.tutorialStep === 5) this.advanceTutorial()
  }

  private handleSkillTreeKey() {
    this.toggleSkillTree()
    if (this.tutorialActive && this.tutorialStep === 6) this.advanceTutorial()
  }

  private handleInventoryKey() {
    this.toggleInventory()
    if (this.tutorialActive && this.tutorialStep === 7) this.advanceTutorial()
  }

  private handleEscape() {
    if (this.isUISettingsOpen) {
      this.closeUISettingsMenu()
    } else if (this.inventoryUI) {
      this.closeInventory()
    } else if (this.skillTreeUI) {
      this.closeSkillTree()
    } else if (this.shopUI.isShopOpen()) {
      this.shopUI.close()
    } else if (this.casinoUI.isOpen) {
      this.casinoUI.close()
    } else {
      // Toggle pause menu
      this.togglePauseMenu()
    }
  }

  private handleTouchAction(action: TouchAction) {
    if (this.isGameOver || !this.player) return
    switch (action) {
      case 'dash': this.handleDash(); break
      case 'reload': this.handleReload(); break
      case 'shop': if (!this.isPaused) this.handleShopKey(); break
      case 'skills': if (!this.isPaused) this.handleSkillTreeKey(); break
      case 'bag': if (!this.isPaused) this.handleInventoryKey(); break
      case 'pause': if (this.canAct()) this.togglePauseMenu(); break
      case 'close': this.handleEscape(); break
    }
  }

  /** Tell the touch overlay whether the sticks should take touches right now. */
  private syncTouchBlock() {
    let state: TouchBlockState = 'play'
    if (this.isGameOver) state = 'over'
    else if (this.isUISettingsOpen || this.inventoryUI || this.skillTreeUI || this.shopUI.isShopOpen() || this.casinoUI.isOpen) state = 'ui'
    else if (this.isPaused || this.physics.world.isPaused) state = 'modal'
    if (state !== this.lastTouchBlock) {
      this.lastTouchBlock = state
      this.emitGameEvent('touchBlock', state)
    }
  }

  /**
   * Right stick: aim and fire. A still thumb fires at the nearest enemy; a pushed stick fires that way,
   * snapping to an enemy within ~20 degrees (light aim assist, since thumbs are less precise than a mouse).
   */
  private updateTouchAim() {
    const p = this.player
    const faceLastDir = () => {
      const d = this.lastTouchDir
      p.aimTarget = d ? { x: p.x + d.x * 400, y: p.y + d.y * 400 } : null
    }
    if (!touchInput.aiming) {
      // Not aiming: face where we're walking, else keep the last facing
      const mx = touchInput.moveX, my = touchInput.moveY
      const mm = Math.hypot(mx, my)
      if (mm > 0) this.lastTouchDir = { x: mx / mm, y: my / mm }
      faceLastDir()
      return
    }
    const ax = touchInput.aimX, ay = touchInput.aimY
    const mag = Math.hypot(ax, ay)
    let target: { x: number; y: number } | null = null
    let best = Infinity
    const dirAngle = Math.atan2(ay, ax)
    this.enemies.children.entries.forEach((e: any) => {
      if (!e.active) return
      const d = Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y)
      if (d > 700) return
      if (mag < 0.2) {
        if (d < best) { best = d; target = { x: e.x, y: e.y } }
      } else {
        const off = Math.abs(Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(p.x, p.y, e.x, e.y) - dirAngle))
        if (off < 0.35 && d < best) { best = d; target = { x: e.x, y: e.y } }
      }
    })
    if (!target) {
      if (mag < 0.2) { faceLastDir(); return }
      target = { x: p.x + (ax / mag) * 400, y: p.y + (ay / mag) * 400 }
    }
    p.aimTarget = target
    const td = Math.hypot(target.x - p.x, target.y - p.y)
    if (td > 0) this.lastTouchDir = { x: (target.x - p.x) / td, y: (target.y - p.y) / td }
    const prevAmmo = p.currentAmmo
    p.shoot(target.x, target.y)
    if (p.currentAmmo < prevAmmo) {
      const shotEffect = p.onShotFired()
      if (shotEffect) this.executeArtifactEffect(shotEffect, p.x, p.y)
    }
  }

  private startTutorial() {
    this.tutorialActive = true
    this.tutorialStep = 1
    this.tutorialMovementDetected = false
    this.tutorialShotFired = false
    this.tutorialReloaded = false
    this.tutorialKillCount = 0
    this.showTutorialStep()
  }

  private showTutorialStep() {
    // Clean up previous tutorial elements
    this.tutorialElements.forEach(el => el.destroy())
    this.tutorialElements = []

    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2

    const touchSteps: Record<number, { text: string; hint: string }> = {
      1: { text: 'Left thumb to Move', hint: 'Drag anywhere on the left side!' },
      2: { text: 'Right thumb to Aim & Fire', hint: 'Hold still to fire at the nearest enemy' },
      3: { text: 'Tap ⟳ to Reload', hint: 'Reload when ammo runs low!' },
      4: { text: 'Kill Enemies to Earn Gold & XP', hint: 'Defeat some enemies!' },
      5: { text: 'Tap 🛒 for the Shop', hint: 'Buy upgrades between floors!' },
      6: { text: 'Tap ⚡ for the Skill Tree', hint: 'Spend skill points!' },
      7: { text: 'Tap 🎒 for Inventory. Good Luck!', hint: 'You\'re ready!' },
    }
    const keySteps: Record<number, { text: string; hint: string }> = {
      1: { text: 'WASD to Move', hint: 'Move around the arena!' },
      2: { text: 'Mouse to Aim, Click to Shoot', hint: 'Fire your weapon!' },
      3: { text: 'Press R to Reload', hint: 'Reload when ammo runs low!' },
      4: { text: 'Kill Enemies to Earn Gold & XP', hint: 'Defeat some enemies!' },
      5: { text: 'Press B for Shop', hint: 'Buy upgrades between floors!' },
      6: { text: 'Press T for Skill Tree', hint: 'Spend skill points!' },
      7: { text: 'Press I for Inventory — Good Luck!', hint: 'You\'re ready!' },
    }

    const steps = touchInput.active ? touchSteps : keySteps
    const step = steps[this.tutorialStep]
    if (!step) { this.completeTutorial(); return }

    // Semi-transparent bottom panel
    const panelH = 80
    const panel = this.add.rectangle(cx, sh - panelH / 2 - 10, sw * 0.6, panelH, 0x000000, 0.7)
      .setScrollFactor(0).setDepth(9500)
    this.tutorialElements.push(panel)

    const mainText = this.add.text(cx, sh - panelH / 2 - 20, step.text, {
      fontSize: '28px', fontStyle: 'bold', color: '#00d9ff',
      stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9501)
    this.tutorialElements.push(mainText)

    // Pulsing animation
    this.tweens.add({ targets: mainText, scale: 1.05, duration: 800, yoyo: true, repeat: -1 })

    const hintText = this.add.text(cx, sh - 30, step.hint, {
      fontSize: '16px', color: '#88c0d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9501)
    this.tutorialElements.push(hintText)

    // Step counter
    const stepText = this.add.text(cx, sh - panelH - 20, `Step ${this.tutorialStep}/7`, {
      fontSize: '14px', color: '#555',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9501)
    this.tutorialElements.push(stepText)
  }

  private updateTutorial() {
    switch (this.tutorialStep) {
      case 1: // Move
        if (this.wasd.W.isDown || this.wasd.A.isDown || this.wasd.S.isDown || this.wasd.D.isDown ||
            touchInput.moveX !== 0 || touchInput.moveY !== 0) {
          this.tutorialMovementDetected = true
        }
        if (this.tutorialMovementDetected) this.advanceTutorial()
        break
      case 2: // Shoot
        if (this.input.activePointer.isDown || touchInput.aiming) this.tutorialShotFired = true
        if (this.tutorialShotFired) this.advanceTutorial()
        break
      case 3: // Reload - detected via key press
        // Checked in input handler
        break
      case 4: // Kill enemies
        if (this.tutorialKillCount >= 1) this.advanceTutorial()
        break
      case 5: // Shop
      case 6: // Skill Tree
      case 7: // Inventory
        // These advance when the key is pressed (handled in input)
        break
    }
  }

  private advanceTutorial() {
    this.tutorialStep++
    if (this.tutorialStep > 7) {
      this.completeTutorial()
    } else {
      this.showTutorialStep()
    }
  }

  private completeTutorial() {
    this.tutorialActive = false
    this.tutorialElements.forEach(el => el.destroy())
    this.tutorialElements = []
    if (typeof window !== 'undefined') {
      localStorage.setItem('dotslayer_tutorial_complete', 'true')
    }
    this.addKillFeedMessage('Tutorial Complete! Good luck, slayer!', '#2ecc71', 5000)
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: PROGRESSIVE HINTS
  // ═══════════════════════════════════════════════════════════════
  private showProgressiveHints(floorNum: number) {
    if (typeof window === 'undefined') return
    const shown = (key: string) => localStorage.getItem(key) === 'true'
    const markShown = (key: string) => localStorage.setItem(key, 'true')

    if (floorNum === 5 && !shown('dotslayer_hint_modifiers')) {
      this.time.delayedCall(3000, () => this.addKillFeedMessage('Floor modifiers now active! Check the icons at top.', '#f39c12', 6000))
      markShown('dotslayer_hint_modifiers')
    }
    if (floorNum === 5 && !shown('dotslayer_hint_miniboss')) {
      this.time.delayedCall(5000, () => this.addKillFeedMessage('Mini-bosses appear on floors ending in 5!', '#e67e22', 6000))
      markShown('dotslayer_hint_miniboss')
    }
    if (floorNum === 10 && !shown('dotslayer_hint_boss')) {
      this.time.delayedCall(3000, () => this.addKillFeedMessage('Bosses have 3 phases — watch for visual changes!', '#ff0266', 6000))
      markShown('dotslayer_hint_boss')
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: FLOOR HAZARD SYSTEM
  // ═══════════════════════════════════════════════════════════════
  private spawnFloorHazards(floorNum: number) {
    const hazardTypes = getHazardsForFloor(floorNum)
    if (hazardTypes.length === 0) return

    // Scale count with floor number: 3 at floor 5, up to 8 at floor 100+
    const count = Math.min(8, 3 + Math.floor(floorNum / 20))

    for (let i = 0; i < count; i++) {
      const type = Phaser.Math.RND.pick(hazardTypes)
      const config = HAZARD_CONFIGS[type]

      // Random position (avoid center spawn area)
      let x: number, y: number
      do {
        x = Phaser.Math.Between(200, this.worldWidth - 200)
        y = Phaser.Math.Between(200, this.worldHeight - 200)
      } while (Phaser.Math.Distance.Between(x, y, this.worldWidth / 2, this.worldHeight / 2) < 300)

      const sprite = this.add.circle(x, y, config.radius, config.color, 0.25)
        .setDepth(50)
        .setStrokeStyle(2, config.color, 0.5)

      // Pulsing animation
      this.tweens.add({
        targets: sprite,
        alpha: { from: 0.15, to: 0.35 },
        duration: 1000 / config.pulseSpeed,
        yoyo: true,
        repeat: -1,
      })

      const isTimedHazard = config.burstDamage > 0 && config.warningTime > 0

      this.activeHazards.push({
        sprite,
        config,
        x, y,
        lastDamageTime: 0,
        isWarning: isTimedHazard,
        activationTime: isTimedHazard ? Date.now() + config.warningTime + Math.random() * 2000 : 0
      })

      // For burst hazards (spike traps, geysers), set up periodic activation
      if (isTimedHazard) {
        const activateHazard = () => {
          if (!sprite.active) return
          // Warning flash
          sprite.setFillStyle(config.color, 0.6)
          this.time.delayedCall(config.warningTime, () => {
            if (!sprite.active) return
            // Burst!
            sprite.setFillStyle(config.color, 0.8)
            this.tweens.add({
              targets: sprite,
              scale: 1.5,
              duration: 150,
              yoyo: true,
              onComplete: () => {
                if (sprite.active) sprite.setFillStyle(config.color, 0.25)
              }
            })
            // Check if player is in range
            const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y)
            if (dist < config.radius * 1.2) {
              this.player.takeDamage(config.burstDamage)
              this.cameras.main.shake(50, 0.003)
            }
          })
          // Schedule next activation
          this.time.delayedCall(3000 + config.warningTime + Math.random() * 2000, activateHazard)
        }
        this.time.delayedCall(2000 + Math.random() * 3000, activateHazard)
      }
    }
  }

  private checkHazardCollisions(delta: number) {
    if (this.activeHazards.length === 0) return
    const now = Date.now()

    for (const hazard of this.activeHazards) {
      if (!hazard.sprite.active) continue
      const config = hazard.config

      // Skip burst-only hazards (handled by timer) and poison fog (handled separately)
      if (config.damagePerSecond <= 0 && config.slowPercent <= 0) continue

      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, hazard.x, hazard.y)
      if (dist > config.radius) continue

      // Continuous damage
      if (config.damagePerSecond > 0 && now - hazard.lastDamageTime > 500) {
        const damage = Math.floor(config.damagePerSecond * 0.5)
        this.player.takeDamage(damage)
        hazard.lastDamageTime = now

        if (this.player.isDead()) this.gameOver()
      }

      // Slow effect
      if (config.slowPercent > 0) {
        this.player.modifierEffects.playerSpeedMult = 1 - config.slowPercent / 100
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: INTERACTABLE OBJECTS
  // ═══════════════════════════════════════════════════════════════
  private spawnInteractables(floorNum: number) {
    if (floorNum < 3) return

    // Health stations (1 per floor after floor 3, 2 after floor 20)
    const healthStationCount = floorNum >= 20 ? 2 : 1
    for (let i = 0; i < healthStationCount; i++) {
      const x = Phaser.Math.Between(300, this.worldWidth - 300)
      const y = Phaser.Math.Between(300, this.worldHeight - 300)

      const container = this.add.container(x, y).setDepth(60)
      const base = this.add.circle(0, 0, 20, 0x2ecc71, 0.6)
      base.setStrokeStyle(2, 0x27ae60, 1)
      const cross1 = this.add.rectangle(0, 0, 16, 4, 0xffffff)
      const cross2 = this.add.rectangle(0, 0, 4, 16, 0xffffff)
      const label = this.add.text(0, -30, 'E: HEAL', {
        fontSize: '11px', color: '#2ecc71', fontStyle: 'bold',
      }).setOrigin(0.5).setAlpha(0)
      container.add([base, cross1, cross2, label])

      this.healthStations.push({ sprite: container, used: false, x, y })
    }

    // Ammo crates (1-2 per floor)
    const ammoCrateCount = floorNum >= 30 ? 2 : 1
    for (let i = 0; i < ammoCrateCount; i++) {
      const x = Phaser.Math.Between(300, this.worldWidth - 300)
      const y = Phaser.Math.Between(300, this.worldHeight - 300)
      const crate = this.add.circle(x, y, 15, 0xf39c12, 0.7)
        .setDepth(60).setStrokeStyle(2, 0xe67e22, 1)
      this.ammoCrates.push(crate)
    }

    // Exploding barrels (1-3 per floor after floor 10)
    if (floorNum >= 10) {
      const barrelCount = Math.min(3, 1 + Math.floor(floorNum / 30))
      for (let i = 0; i < barrelCount; i++) {
        const x = Phaser.Math.Between(300, this.worldWidth - 300)
        const y = Phaser.Math.Between(300, this.worldHeight - 300)
        const sprite = this.add.circle(x, y, 18, 0xe74c3c, 0.8)
          .setDepth(60).setStrokeStyle(3, 0xc0392b, 1)
        this.explodingBarrels.push({ sprite, x, y, health: 30 })
      }
    }
  }

  private checkInteractableProximity() {
    // Health stations
    for (const station of this.healthStations) {
      if (station.used) continue
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, station.x, station.y)
      const label = station.sprite.getAt(3) as Phaser.GameObjects.Text
      if (dist < 60) {
        label.setAlpha(1)
        if (this.wasd && this.input.keyboard && this.input.keyboard.checkDown(this.input.keyboard.addKey('E'), 300)) {
          station.used = true
          this.player.heal(50)
          this.addKillFeedMessage('+50 HP from Health Station!', '#2ecc71', 3000)
          station.sprite.setAlpha(0.3)
        }
      } else {
        label.setAlpha(0)
      }
    }

    // Ammo crates (auto-collect)
    for (let i = this.ammoCrates.length - 1; i >= 0; i--) {
      const crate = this.ammoCrates[i]
      if (!crate.active) continue
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y)
      if (dist < 40) {
        this.player.addAmmo(Math.floor(this.player.maxAmmo * 0.5))
        this.addKillFeedMessage('Ammo Crate: +50% ammo!', '#f39c12', 3000)
        crate.destroy()
        this.ammoCrates.splice(i, 1)
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: MINI-BOSS SPAWNING
  // ═══════════════════════════════════════════════════════════════
  private spawnMiniBoss(floorNum: number) {
    const bossTypes: BossType[] = ['tank', 'speed', 'sniper', 'healer', 'mega']
    const bossType = bossTypes[Math.floor(floorNum / 10) % bossTypes.length]

    const x = Phaser.Math.Between(500, this.worldWidth - 500)
    const y = Phaser.Math.Between(500, this.worldHeight - 500)

    const miniBoss = Boss.createMiniBoss(this, x, y, bossType)
    // Scale with floor difficulty
    const diffMult = 1 + (floorNum / 50)
    miniBoss.health = Math.floor(miniBoss.health * diffMult)
    miniBoss.maxHealth = miniBoss.health
    this.bosses.add(miniBoss)

    this.addKillFeedMessage(`Mini-Boss: ${bossType.toUpperCase()} approaches!`, '#e67e22', 4000)
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: BOSS ARENA HAZARDS
  // ═══════════════════════════════════════════════════════════════
  private spawnBossArenaHazards(floorNum: number) {
    // Determine boss type for this floor
    const bossTypes: BossType[] = ['tank', 'speed', 'sniper', 'healer', 'mega',
      'hydra', 'dragon', 'reaper', 'titan', 'phoenix',
      'void_lord', 'mecha_overlord', 'time_weaver', 'plague_mother', 'architect']
    const bossIndex = Math.floor(floorNum / 10) - 1
    const bossType = bossTypes[bossIndex % bossTypes.length]

    const hazardMap: Record<string, { color: number; count: number; damage: number }> = {
      dragon: { color: 0xff4500, count: 5, damage: 20 },
      phoenix: { color: 0xf9ca24, count: 4, damage: 15 },
      titan: { color: 0x6c5b7b, count: 6, damage: 25 },
      void_lord: { color: 0x2d0050, count: 4, damage: 18 },
      plague_mother: { color: 0x27ae60, count: 5, damage: 12 },
      inferno: { color: 0xff6600, count: 4, damage: 20 },
    }

    const hazardConfig = hazardMap[bossType]
    if (!hazardConfig) return

    for (let i = 0; i < hazardConfig.count; i++) {
      const angle = (i / hazardConfig.count) * Math.PI * 2
      const dist = 200 + Math.random() * 300
      const hx = this.worldWidth / 2 + Math.cos(angle) * dist
      const hy = this.worldHeight / 2 + Math.sin(angle) * dist

      const sprite = this.add.circle(hx, hy, 50, hazardConfig.color, 0.2)
        .setDepth(50).setStrokeStyle(2, hazardConfig.color, 0.4)

      this.tweens.add({
        targets: sprite,
        alpha: { from: 0.15, to: 0.4 },
        scale: { from: 0.9, to: 1.1 },
        duration: 1500,
        yoyo: true,
        repeat: -1,
      })

      this.activeHazards.push({
        sprite,
        config: { ...HAZARD_CONFIGS.lava_zone, color: hazardConfig.color, damagePerSecond: hazardConfig.damage, radius: 50 },
        x: hx, y: hy,
        lastDamageTime: 0,
        isWarning: false,
        activationTime: 0
      })
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: BOSS LOOT EXPLOSION
  // ═══════════════════════════════════════════════════════════════
  private handleBossLootExplosion(detail: { x: number; y: number; count: number; guaranteedRarity: string; bossType: string; isLegendary: boolean }) {
    const { x, y, count, guaranteedRarity, isLegendary } = detail

    // Spawn items in a ring pattern
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const dist = 80 + Math.random() * 40
      const ix = x + Math.cos(angle) * dist
      const iy = y + Math.sin(angle) * dist

      // Roll item with guaranteed minimum rarity
      const floorNum = this.isEndlessMode ? endlessMode.getCurrentFloor() : this.floorManager.getCurrentFloorNumber()
      let item = rollItemDrop(floorNum, 1.0) // 100% drop chance
      if (!item) item = ITEM_POOL[Math.floor(Math.random() * ITEM_POOL.length)]

      const itemDrop = new ItemDrop(this, ix, iy, item)
      this.itemDrops.add(itemDrop)

      // Scatter animation
      itemDrop.setPosition(x, y)
      this.tweens.add({
        targets: itemDrop,
        x: ix,
        y: iy,
        duration: 500 + Math.random() * 300,
        ease: 'Back.easeOut',
      })
    }

    // NEXUS UPDATE: Also roll for artifact drop from bosses
    const artifact = rollArtifactDrop(true, isLegendary)
    if (artifact) {
      this.time.delayedCall(800, () => {
        this.showArtifactDrop(x, y, artifact)
      })
    }
  }

  private showArtifactDrop(x: number, y: number, artifact: ArtifactDefinition) {
    // Create special artifact drop visual
    const artifactSprite = this.add.circle(x, y, 25, artifact.color, 0.9)
      .setDepth(200).setStrokeStyle(4, 0xffd700, 1)

    // Glow effect
    this.tweens.add({
      targets: artifactSprite,
      scale: { from: 0.8, to: 1.2 },
      alpha: { from: 0.7, to: 1 },
      duration: 600,
      yoyo: true,
      repeat: -1,
    })

    // Label
    const label = this.add.text(x, y - 40, `${artifact.icon} ${artifact.name}`, {
      fontSize: '16px', fontStyle: 'bold',
      color: artifact.rarity === ItemRarity.LEGENDARY ? '#ffd700' : '#9b59b6',
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(201)

    // Auto-collect when player walks over
    const checkCollect = this.time.addEvent({
      delay: 100,
      loop: true,
      callback: () => {
        if (!artifactSprite.active) return
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y)
        if (dist < 50) {
          const added = this.player.addArtifactToInventory(artifact)
          if (added) {
            if (!this.player.equippedArtifact) {
              this.player.equipArtifact(artifact)
            }
            this.addKillFeedMessage(`${artifact.icon} ${artifact.name} acquired! ${artifact.description}`,
              artifact.rarity === ItemRarity.LEGENDARY ? '#ffd700' : '#9b59b6', 6000)
          } else {
            this.addKillFeedMessage(`Already have ${artifact.name}`, '#95a5a6', 3000)
          }
          artifactSprite.destroy()
          label.destroy()
          checkCollect.remove()
        }
      }
    })

    // Despawn after 30 seconds
    this.time.delayedCall(30000, () => {
      if (artifactSprite.active) { artifactSprite.destroy(); label.destroy(); checkCollect.remove() }
    })
  }

  // ═══════════════════════════════════════════════════════════════
  // NEXUS UPDATE: ARTIFACT EFFECT EXECUTION
  // ═══════════════════════════════════════════════════════════════
  private executeArtifactEffect(effect: ArtifactEffect, x: number, y: number) {
    switch (effect.type) {
      case 'freeze_time':
        this.freezeAllEnemies(effect.duration)
        this.addKillFeedMessage('⏱️ Time Frozen!', '#74b9ff', 2000)
        break

      case 'black_hole':
        this.createBlackHole(effect.duration, x, y)
        break

      case 'reflect_damage':
        // Visual feedback
        this.cameras.main.flash(100, 200, 200, 255, false)
        break

      case 'damage_multiplier':
        this.player.activateDamageBoost(effect.duration || 5000)
        break

      case 'heal': {
        const healAmount = Math.floor(this.player.maxHealth * effect.percent)
        this.player.heal(healAmount)
        break
      }

      case 'chain_lightning':
        this.startChainLightning(1000)
        break

      case 'fire_nova': {
        // Damage all enemies in radius
        const enemies = this.enemies.children.entries as any[]
        enemies.forEach((enemy: any) => {
          if (!enemy.active) return
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
          if (dist < effect.radius) {
            enemy.takeDamage(effect.damage)
          }
        })
        // Visual
        const nova = this.add.circle(this.player.x, this.player.y, 30, 0xff4500, 0.6)
        this.tweens.add({
          targets: nova,
          scale: effect.radius / 30,
          alpha: 0,
          duration: 500,
          onComplete: () => nova.destroy()
        })
        break
      }

      case 'revive':
        this.player.health = Math.floor(this.player.maxHealth * effect.healthPercent)
        this.addKillFeedMessage('🔥 Phoenix Plume: REVIVED!', '#ff6600', 5000)
        this.cameras.main.flash(500, 255, 150, 0, false)
        break

      case 'freeze_enemies':
        this.freezeAllEnemies(effect.duration)
        break

      case 'damage_aura':
        // Handled passively — damage nearby enemies
        this.enemies.children.entries.forEach((enemy: any) => {
          if (!enemy.active) return
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y)
          if (dist < effect.radius) {
            enemy.takeDamage(Math.floor(effect.dps * 0.5))
          }
        })
        break

      case 'buff_damage':
        this.player.activateDamageBoost(effect.duration)
        this.addKillFeedMessage(`💀 +${effect.percent}% Damage for ${effect.duration / 1000}s!`, '#8e44ad', 3000)
        break

      case 'instant_reload':
        this.player.currentAmmo = this.player.maxAmmo * 2
        this.addKillFeedMessage('⚛️ Quantum Reload: Double Magazine!', '#6c5ce7', 3000)
        break

      case 'teleport_behind':
        // Teleport behind nearest enemy
        const nearest = this.getNearestEnemy()
        if (nearest) {
          const behindAngle = Phaser.Math.Angle.Between(nearest.x, nearest.y, this.player.x, this.player.y)
          this.player.setPosition(
            nearest.x + Math.cos(behindAngle) * -60,
            nearest.y + Math.sin(behindAngle) * -60
          )
        }
        break

      case 'stun_boss':
        // Stun all active bosses
        this.bosses.children.entries.forEach((boss: any) => {
          if (boss.active) {
            boss.setVelocity(0, 0)
            boss.setTint(0xffffff)
            this.time.delayedCall(effect.duration, () => { if (boss.active) boss.clearTint() })
          }
        })
        break
    }
  }

  // ═══════════════════════════════════════
  // INVENTORY / GEAR UI (I key)
  // ═══════════════════════════════════════
  private toggleInventory() {
    if (this.inventoryUI) {
      this.closeInventory()
    } else {
      this.openInventory()
    }
  }

  private closeInventory() {
    if (!this.inventoryUI) return
    this.inventoryUI.forEach((el: any) => el.destroy())
    this.inventoryUI = null
    this.physics.resume()
  }

  private openInventory() {
    if (this.inventoryUI || this.skillTreeUI || this.shopUI.isShopOpen() || this.casinoUI.isOpen || this.isPaused || this.isGameOver) return

    this.physics.pause()
    const uiElements: any[] = []
    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2
    const cy = sh / 2

    // Overlay
    const overlay = this.add.rectangle(cx, cy, sw * 2, sh * 2, 0x000000, 0.75)
      .setScrollFactor(0).setDepth(8000)
    uiElements.push(overlay)

    // Panel
    const pw = Math.min(750, sw * 0.9)
    const ph = Math.min(550, sh * 0.85)
    const panel = this.add.rectangle(cx, cy, pw, ph, 0x0d1b2a, 0.95)
      .setScrollFactor(0).setDepth(8001).setStrokeStyle(2, 0x00d9ff, 0.8)
    uiElements.push(panel)

    // Title
    const title = this.add.text(cx, cy - ph / 2 + 25, 'GEAR & ITEMS', {
      fontSize: '28px', fontStyle: 'bold', color: '#00d9ff',
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(title)

    // Close hint
    const closeHint = this.add.text(cx + pw / 2 - 10, cy - ph / 2 + 12, 'I / ESC to close', {
      fontSize: '12px', color: '#88c0d0',
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(closeHint)

    const leftX = cx - pw / 2 + 25
    let curY = cy - ph / 2 + 60

    // ─── COLLECTED ITEMS ───
    const collectedLabel = this.add.text(leftX, curY, `COLLECTED ITEMS (${this.collectedItemIds.length})`, {
      fontSize: '16px', fontStyle: 'bold', color: '#f39c12',
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(collectedLabel)
    curY += 28

    if (this.collectedItemIds.length === 0) {
      const noItems = this.add.text(leftX + 10, curY, 'No items collected yet. Kill enemies to find drops!', {
        fontSize: '13px', color: '#7f8c8d',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(noItems)
      curY += 24
    } else {
      // Show collected items in a grid
      const colWidth = Math.floor((pw - 60) / 3)
      let col = 0
      for (const itemId of this.collectedItemIds) {
        const itemDef = ITEM_POOL.find(i => i.id === itemId)
        if (!itemDef) continue

        const rarityColors: Record<string, string> = {
          common: '#95a5a6', uncommon: '#2ecc71', rare: '#3498db', epic: '#9b59b6', legendary: '#ffd700'
        }
        const color = rarityColors[itemDef.rarity] || '#ffffff'
        const ix = leftX + 10 + col * colWidth
        const itemText = this.add.text(ix, curY, `${itemDef.name}`, {
          fontSize: '12px', color,
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(itemText)

        const descText = this.add.text(ix, curY + 14, itemDef.description, {
          fontSize: '10px', color: '#7f8c8d',
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(descText)

        col++
        if (col >= 3) { col = 0; curY += 32 }
      }
      if (col > 0) curY += 32
    }

    curY += 10

    // ─── ITEM SETS ───
    const setsLabel = this.add.text(leftX, curY, 'ITEM SETS', {
      fontSize: '16px', fontStyle: 'bold', color: '#00d9ff',
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(setsLabel)
    curY += 28

    const setProgress = getSetProgress(this.collectedItemIds)
    for (const sp of setProgress) {
      const setColor = `#${sp.set.color.toString(16).padStart(6, '0')}`
      const owned = sp.piecesOwned
      const total = sp.totalPieces

      // Set name + progress
      const setHeader = this.add.text(leftX + 10, curY, `${sp.set.icon} ${sp.set.name}  (${owned}/${total})`, {
        fontSize: '14px', fontStyle: 'bold', color: owned > 0 ? setColor : '#555',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(setHeader)
      curY += 20

      // Show individual items in the set
      for (const itemId of sp.set.itemIds) {
        const itemDef = ITEM_POOL.find(i => i.id === itemId)
        const hasItem = sp.ownedItems.includes(itemId)
        const mark = hasItem ? '✓' : '○'
        const itemColor = hasItem ? '#2ecc71' : '#555'
        const itemName = itemDef ? itemDef.name : itemId
        const itemText = this.add.text(leftX + 20, curY, `${mark} ${itemName}`, {
          fontSize: '11px', color: itemColor,
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(itemText)
        curY += 16
      }

      // Show bonuses
      for (const bonus of sp.set.bonuses) {
        const isActive = owned >= bonus.pieces
        const bonusText = this.add.text(leftX + 20, curY, `(${bonus.pieces}pc) ${bonus.description}`, {
          fontSize: '11px', fontStyle: isActive ? 'bold' : 'normal',
          color: isActive ? '#2ecc71' : '#666',
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(bonusText)
        curY += 16
      }

      curY += 8
    }

    // ─── WEAPON MASTERY ───
    curY = Math.min(curY, cy + ph / 2 - 120) // Clamp if needed
    const masteryLabel = this.add.text(leftX, curY, 'WEAPON MASTERY', {
      fontSize: '16px', fontStyle: 'bold', color: '#e74c3c',
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(masteryLabel)
    curY += 28

    const allMastery = weaponMastery.getAllMasteryData()
    const masteryWithKills = allMastery.filter(m => m.bonus.kills > 0)
    if (masteryWithKills.length === 0) {
      const noMastery = this.add.text(leftX + 10, curY, 'Kill enemies to level up weapon mastery!', {
        fontSize: '13px', color: '#7f8c8d',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(noMastery)
    } else {
      const colW = Math.floor((pw - 60) / 2)
      let mCol = 0
      for (const m of masteryWithKills) {
        const rankColor = `#${m.bonus.rank.color.toString(16).padStart(6, '0')}`
        const mx = leftX + 10 + mCol * colW
        const mText = this.add.text(mx, curY, `${m.bonus.rank.icon} ${m.weaponName}: ${m.bonus.rank.name}`, {
          fontSize: '12px', color: rankColor,
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(mText)

        const killsText = this.add.text(mx, curY + 14, `${m.bonus.kills} kills — +${m.bonus.rank.damageBonusPct}% dmg`, {
          fontSize: '10px', color: '#88c0d0',
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(killsText)

        mCol++
        if (mCol >= 2) { mCol = 0; curY += 32 }
      }
    }

    // ─── ARTIFACTS ───
    curY += 16
    curY = Math.min(curY, cy + ph / 2 - 60)
    const artifactLabel = this.add.text(leftX, curY, 'ARTIFACTS', {
      fontSize: '16px', fontStyle: 'bold', color: '#ffd700',
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(artifactLabel)
    curY += 28

    // Equipped artifact
    if (this.player.equippedArtifact) {
      const a = this.player.equippedArtifact
      const eqColor = a.rarity === ItemRarity.LEGENDARY ? '#ffd700' : '#9b59b6'
      const eqText = this.add.text(leftX + 10, curY, `EQUIPPED: ${a.icon} ${a.name}`, {
        fontSize: '14px', fontStyle: 'bold', color: eqColor,
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(eqText)
      curY += 18
      const eqDesc = this.add.text(leftX + 20, curY, a.description, {
        fontSize: '11px', color: '#88c0d0',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(eqDesc)
      curY += 20

      // Unequip button
      const unequipBtn = this.add.text(leftX + 20, curY, '[Unequip]', {
        fontSize: '12px', color: '#e74c3c',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
      unequipBtn.on('pointerdown', () => {
        this.player.unequipArtifact()
        this.closeInventory()
        this.openInventory()
      })
      uiElements.push(unequipBtn)
      curY += 22
    } else {
      const noArt = this.add.text(leftX + 10, curY, 'No artifact equipped. Kill bosses to find artifacts!', {
        fontSize: '13px', color: '#7f8c8d',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(noArt)
      curY += 22
    }

    // Artifact inventory
    if (this.player.artifactInventory.length > 0) {
      const invLabel = this.add.text(leftX + 10, curY, 'Inventory:', {
        fontSize: '12px', color: '#88c0d0',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(invLabel)
      curY += 18

      for (const a of this.player.artifactInventory) {
        const aColor = a.rarity === ItemRarity.LEGENDARY ? '#ffd700' : '#9b59b6'
        const aText = this.add.text(leftX + 20, curY, `${a.icon} ${a.name} - ${a.description}`, {
          fontSize: '11px', color: aColor,
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
        aText.on('pointerdown', () => {
          this.player.equipArtifact(a)
          this.closeInventory()
          this.openInventory()
        })
        aText.on('pointerover', () => aText.setColor('#ffffff'))
        aText.on('pointerout', () => aText.setColor(aColor))
        uiElements.push(aText)
        curY += 16
      }
    }

    // ─── EVOLUTION UPDATE: CRAFTING MATERIALS ───
    curY += 16
    curY = Math.min(curY, cy + ph / 2 - 40)
    const craftLabel = this.add.text(leftX, curY, 'CRAFTING MATERIALS', {
      fontSize: '16px', fontStyle: 'bold', color: '#ff6600',
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
    uiElements.push(craftLabel)
    curY += 24

    try {
      const mats = craftingSystem.getMaterials()
      const shardText = `🔥${mats.shards.fire} ❄️${mats.shards.ice} ⚡${mats.shards.lightning} 🌀${mats.shards.void}  Dust: ${mats.dust}`
      const shardDisplay = this.add.text(leftX + 10, curY, shardText, {
        fontSize: '12px', color: '#88c0d0',
      }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
      uiElements.push(shardDisplay)
      curY += 18

      const gems = craftingSystem.getGems()
      const gemEntries = Object.entries(gems).filter(([, v]) => v > 0)
      if (gemEntries.length > 0) {
        const gemText = gemEntries.map(([id, count]) => {
          const def = GEM_DEFINITIONS.find(g => g.id === id)
          return `${def?.name || id}: ${count}`
        }).join(', ')
        const gemDisplay = this.add.text(leftX + 10, curY, `Gems: ${gemText}`, {
          fontSize: '11px', color: '#88c0d0',
        }).setOrigin(0, 0).setScrollFactor(0).setDepth(8002)
        uiElements.push(gemDisplay)
      }
    } catch (e) { /* ignore */ }

    this.inventoryUI = uiElements
  }

  // ═══════════════════════════════════════════════════════════════
  // CONVERGENCE UPDATE: Companion System
  // ═══════════════════════════════════════════════════════════════

  private createCompanionVisual() {
    const compDef = companionSystem.getActiveCompanionDef()
    if (!compDef) return

    this.companionVisual = this.add.circle(this.player.x, this.player.y, 10, compDef.color)
    this.companionVisual.setDepth(90)
    this.companionVisual.setAlpha(0.9)
    // Add a small glow effect
    this.companionVisual.setStrokeStyle(2, compDef.color, 0.5)
  }

  private updateCompanion(time: number, delta: number) {
    if (!this.companionVisual || !companionSystem.getActiveCompanion()) return

    const compType = companionSystem.getActiveCompanion()!
    const compDef = companionSystem.getActiveCompanionDef()!

    // Orbit around player
    this.companionOrbitAngle += delta * 0.003
    const orbitRadius = 80
    const targetX = this.player.x + Math.cos(this.companionOrbitAngle) * orbitRadius
    const targetY = this.player.y + Math.sin(this.companionOrbitAngle) * orbitRadius
    this.companionVisual.x = targetX
    this.companionVisual.y = targetY

    // Type-specific AI behaviors
    switch (compType) {
      case 'attack_drone':
        this.updateAttackDrone(time)
        break
      case 'shield_bot':
        this.updateShieldBot(time)
        break
      case 'heal_sprite':
        this.updateHealSprite(time)
        break
      case 'loot_magnet':
        this.updateLootMagnet(delta)
        break
    }
  }

  private updateAttackDrone(time: number) {
    const level = companionSystem.getLevel('attack_drone')
    let fireInterval = 800 - level * 10 // Gets faster with level
    // Level 30 ability: Overclock permanent +50% fire rate
    if (level >= 30) fireInterval *= 0.5

    if (time - this.companionLastAttackTime < fireInterval) return

    const nearest = this.getNearestEnemy()
    if (!nearest) return

    const dist = Phaser.Math.Distance.Between(this.companionVisual!.x, this.companionVisual!.y, nearest.x, nearest.y)
    if (dist > 400) return

    this.companionLastAttackTime = time
    const damage = companionSystem.getEffectiveValue('attack_drone')

    // Create a bullet visual
    const angle = Phaser.Math.Angle.Between(this.companionVisual!.x, this.companionVisual!.y, nearest.x, nearest.y)
    const bullet = this.add.circle(this.companionVisual!.x, this.companionVisual!.y, 3, 0xff4444)
    bullet.setDepth(85)

    this.tweens.add({
      targets: bullet,
      x: nearest.x,
      y: nearest.y,
      duration: 200,
      onComplete: () => {
        bullet.destroy()
        if (nearest.active) {
          const killed = nearest.takeDamage(damage)
          if (killed) {
            this.enemiesKilled++
            this.runStats.totalKills++
            this.createExplosion(nearest.x, nearest.y, false)
            nearest.destroy()
          }
        }
      }
    })
  }

  private updateShieldBot(time: number) {
    if (!this.companionShieldReady && time > this.companionShieldCooldownEnd) {
      this.companionShieldReady = true
      // Visual indicator
      if (this.companionVisual) {
        this.companionVisual.setStrokeStyle(3, 0x4444ff, 0.8)
      }
    }
  }

  // Call this from damage handling to check shield block
  private tryCompanionShieldBlock(): boolean {
    if (!companionSystem.getActiveCompanion() || companionSystem.getActiveCompanion() !== 'shield_bot') return false
    if (!this.companionShieldReady) return false

    const level = companionSystem.getLevel('shield_bot')
    const cooldown = companionSystem.getEffectiveValue('shield_bot') // decreases with level
    const blocksAvailable = level >= 30 ? 3 : 1

    this.companionShieldReady = false
    this.companionShieldCooldownEnd = this.time.now + Math.max(3000, cooldown)

    if (this.companionVisual) {
      this.companionVisual.setStrokeStyle(1, 0x4444ff, 0.3)
      // Shield flash effect
      this.cameras.main.flash(200, 68, 68, 255, false)
    }

    this.addKillFeedMessage('🛡️ Shield Bot blocked an attack!', '#4444ff', 2000)
    return true
  }

  private updateHealSprite(time: number) {
    if (time - this.companionLastHealTick < 1000) return
    this.companionLastHealTick = time

    const healPerSec = companionSystem.getEffectiveValue('heal_sprite')
    if (this.player.health < this.player.maxHealth) {
      this.player.heal(healPerSec)
    }
  }

  private updateLootMagnet(delta: number) {
    const radius = companionSystem.getEffectiveValue('loot_magnet')

    // Pull item drops toward player
    this.itemDrops.children.entries.forEach((item: any) => {
      if (!item.active) return
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, item.x, item.y)
      if (dist < radius && dist > 10) {
        const angle = Phaser.Math.Angle.Between(item.x, item.y, this.player.x, this.player.y)
        const pullSpeed = 300 * (1 - dist / radius)
        item.x += Math.cos(angle) * pullSpeed * (delta / 1000)
        item.y += Math.sin(angle) * pullSpeed * (delta / 1000)
      }
    })
  }

  // ═══════════════════════════════════════════════════════════════
  // CONVERGENCE UPDATE: Elemental Effects
  // ═══════════════════════════════════════════════════════════════

  private applyElementalEffect(enemy: any, config: { dotDPS?: number, dotDuration?: number, slowPercent?: number, slowDuration?: number, chainChance?: number, chainRange?: number, hpPercent?: number, color: number, type: string }) {
    const now = this.time.now

    // Fire DOT
    if (config.dotDPS && config.dotDuration) {
      this.enemyDOTs.set(enemy, {
        element: 'fire',
        dps: config.dotDPS,
        endTime: now + config.dotDuration * 1000,
        lastTick: now
      })
      enemy.setTint?.(0xff6600)
      this.audioManager.playSound('elementalFire')
    }

    // Ice slow
    if (config.slowPercent && config.slowDuration) {
      this.enemySlows.set(enemy, {
        percent: config.slowPercent / 100,
        endTime: now + config.slowDuration * 1000
      })
      enemy.setTint?.(0x00ccff)
      if (enemy.speed) {
        enemy.speed *= (1 - config.slowPercent / 100)
      }
      this.audioManager.playSound('elementalIce')
    }

    // Lightning chain
    if (config.chainChance && config.chainRange && Math.random() < config.chainChance) {
      this.chainLightning(enemy, config.chainRange)
      this.audioManager.playSound('elementalLightning')
    }

    // Void effect (damage applied in bulletHitEnemy)
    if (config.hpPercent) {
      this.audioManager.playSound('elementalVoid')
      // Purple flash on enemy
      if (enemy.active) {
        enemy.setTint?.(0x9900ff)
        this.time.delayedCall(200, () => {
          if (enemy.active) enemy.clearTint?.()
        })
      }
    }
  }

  private chainLightning(source: any, range: number) {
    // Find nearest enemy to source (excluding source)
    let nearest: any = null
    let nearestDist = Infinity

    this.enemies.children.entries.forEach((enemy: any) => {
      if (!enemy.active || enemy === source) return
      const dist = Phaser.Math.Distance.Between(source.x, source.y, enemy.x, enemy.y)
      if (dist < range && dist < nearestDist) {
        nearestDist = dist
        nearest = enemy
      }
    })

    if (!nearest) return

    // Visual chain arc
    const line = this.add.line(0, 0, source.x, source.y, nearest.x, nearest.y, 0xffff00, 0.8)
    line.setLineWidth(2).setDepth(100)
    this.time.delayedCall(150, () => line.destroy())

    // Chain damage (50% of original)
    const chainDamage = Math.floor(this.player.getCurrentWeaponDamage() * 0.5)
    const killed = nearest.takeDamage(chainDamage)
    if (killed) {
      this.enemiesKilled++
      this.runStats.totalKills++
      this.createExplosion(nearest.x, nearest.y, false)
      nearest.destroy()
    }
  }

  private processElementalEffects(time: number, _delta: number) {
    // Process DOTs
    const dotsToRemove: any[] = []
    this.enemyDOTs.forEach((dot, enemy) => {
      if (!enemy.active || time > dot.endTime) {
        dotsToRemove.push(enemy)
        if (enemy.active) enemy.clearTint?.()
        return
      }
      if (time - dot.lastTick >= 1000) {
        dot.lastTick = time
        const killed = enemy.takeDamage(dot.dps)
        if (killed) {
          dotsToRemove.push(enemy)
          this.enemiesKilled++
          this.runStats.totalKills++
          this.createExplosion(enemy.x, enemy.y, false)
          enemy.destroy()
        }
      }
    })
    dotsToRemove.forEach(e => this.enemyDOTs.delete(e))

    // Process slow expiry
    const slowsToRemove: any[] = []
    this.enemySlows.forEach((slow, enemy) => {
      if (!enemy.active || time > slow.endTime) {
        slowsToRemove.push(enemy)
        if (enemy.active) {
          enemy.clearTint?.()
          if (enemy.speed) enemy.speed /= (1 - slow.percent)
        }
      }
    })
    slowsToRemove.forEach(e => this.enemySlows.delete(e))
  }

  // ═══════════════════════════════════════════════════════════════
  // CONVERGENCE UPDATE: Elemental Core Drops
  // ═══════════════════════════════════════════════════════════════

  private tryDropElementalCore(x: number, y: number, isBoss: boolean) {
    const dropChance = isBoss ? 0.15 : 0.05
    // Apply NG+ loot quality multiplier
    const ngMods = prestigeSystem.getNGPlusModifiers()
    const adjustedChance = dropChance * ngMods.lootQualityMult

    if (Math.random() > adjustedChance) return

    // Get element based on current floor theme
    const floorNum = this.floorManager.getCurrentFloorNumber()
    const theme = getThemeForFloor(floorNum)
    const element = elementalSystem.getElementForTheme(theme?.name || 'arena')
    const config = ELEMENT_CONFIGS[element]

    elementalSystem.addCore(element)

    // Visual notification
    const corePickup = this.add.circle(x, y, 8, config.color)
    corePickup.setDepth(100).setAlpha(0.9)
    corePickup.setStrokeStyle(2, 0xffffff, 0.5)

    this.tweens.add({
      targets: corePickup,
      y: y - 40,
      alpha: 0,
      scale: 0.3,
      duration: 1000,
      onComplete: () => corePickup.destroy()
    })

    this.addKillFeedMessage(`💎 ${config.name} Core collected!`, `#${config.color.toString(16).padStart(6, '0')}`, 3000)
  }

  // ═══════════════════════════════════════════════════════════════
  // EVOLUTION UPDATE: Floor Events & NPCs
  // ═══════════════════════════════════════════════════════════════

  private triggerFloorEvent(event: FloorEventConfig, floorNum: number) {
    // Clear any previous event elements
    this.floorEventElements.forEach(e => e.destroy())
    this.floorEventElements = []

    this.addKillFeedMessage(`${event.icon} ${event.name}!`, '#ffd700', 4000)

    switch (event.type) {
      case 'treasure_goblin':
        this.spawnTreasureGoblin(floorNum)
        break
      case 'elite_ambush':
        this.spawnEliteAmbush(floorNum)
        break
      case 'shop_caravan':
        this.showShopCaravan(floorNum)
        break
      case 'blessing_shrine':
        this.showBlessingChoice()
        break
      case 'cursed_chest':
        this.showCursedChestPrompt()
        break
    }
  }

  private spawnTreasureGoblin(floorNum: number) {
    const x = Phaser.Math.Between(300, this.worldWidth - 300)
    const y = Phaser.Math.Between(300, this.worldHeight - 300)

    this.treasureGoblin = this.add.circle(x, y, 16, 0xffd700).setDepth(100)
    this.treasureGoblin.setStrokeStyle(3, 0xff6600)

    // Move goblin randomly and fast
    const moveGoblin = () => {
      if (!this.treasureGoblin || !this.treasureGoblin.active) return
      const tx = Phaser.Math.Between(200, this.worldWidth - 200)
      const ty = Phaser.Math.Between(200, this.worldHeight - 200)
      this.tweens.add({
        targets: this.treasureGoblin,
        x: tx, y: ty,
        duration: 1500,
        ease: 'Sine.easeInOut',
        onComplete: () => moveGoblin(),
      })
    }
    moveGoblin()
    this.floorEventElements.push(this.treasureGoblin)

    // Label
    const label = this.add.text(x, y - 25, '💰 TREASURE GOBLIN', {
      fontSize: '14px', color: '#ffd700', fontStyle: 'bold', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(101)
    this.floorEventElements.push(label)

    // Timer: 10 seconds to kill
    this.treasureGoblinTimer = this.time.delayedCall(10000, () => {
      if (this.treasureGoblin?.active) {
        this.addKillFeedMessage('💰 Treasure Goblin escaped!', '#ff6600', 3000)
        this.treasureGoblin.destroy()
        label.destroy()
      }
    })

    // Make clickable for bonus reward
    this.treasureGoblin.setInteractive()
    this.treasureGoblin.on('pointerdown', () => {
      // Check if player is close enough
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.treasureGoblin!.x, this.treasureGoblin!.y)
      if (dist < 200) {
        const goldReward = 500 + floorNum * 20
        this.player.addMoney(goldReward)
        this.addKillFeedMessage(`💰 Goblin caught! +$${goldReward}`, '#ffd700', 4000)
        this.visualEffects?.createItemPickupEffect(this.treasureGoblin!.x, this.treasureGoblin!.y, 'legendary')
        this.audioManager.playSound('upgrade')
        this.treasureGoblin!.destroy()
        label.destroy()
        if (this.treasureGoblinTimer) this.treasureGoblinTimer.remove()
      }
    })
  }

  private spawnEliteAmbush(floorNum: number) {
    const count = 5 + Math.floor(floorNum / 15)
    const eliteTypes = [EnemyType.BERSERKER, EnemyType.ASSASSIN, EnemyType.SHIELDER, EnemyType.VAMPIRE]

    this.addKillFeedMessage(`⚔️ ${count} Elite enemies incoming!`, '#ff0000', 3000)

    for (let i = 0; i < count; i++) {
      const x = this.player.x + Phaser.Math.Between(-400, 400)
      const y = this.player.y + Phaser.Math.Between(-400, 400)
      const type = Phaser.Math.RND.pick(eliteTypes)
      const enemy = new AdvancedEnemy(this, x, y, type)
      enemy.health *= 1.5
      enemy.maxHealth = enemy.health
      enemy.setTint(0xff6600) // Mark as elite
      this.enemies.add(enemy)
    }
  }

  private showShopCaravan(floorNum: number) {
    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2
    const cy = sh / 2
    const uiElements: Phaser.GameObjects.GameObject[] = []

    const overlay = this.add.rectangle(cx, cy, sw * 2, sh * 2, 0x000000, 0.6)
      .setScrollFactor(0).setDepth(8000)
    uiElements.push(overlay)

    const panel = this.add.rectangle(cx, cy, 400, 300, 0x0d1b2a, 0.95)
      .setScrollFactor(0).setDepth(8001).setStrokeStyle(2, 0xffd700)
    uiElements.push(panel)

    const title = this.add.text(cx, cy - 120, '🏪 SHOP CARAVAN', {
      fontSize: '24px', fontStyle: 'bold', color: '#ffd700', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(title)

    // Generate 3 random rare+ items
    const rareItems = ITEM_POOL.filter(i =>
      i.rarity === ItemRarity.RARE || i.rarity === ItemRarity.EPIC || i.rarity === ItemRarity.LEGENDARY
    )
    const shuffled = [...rareItems].sort(() => Math.random() - 0.5).slice(0, 3)

    let yOff = cy - 60
    for (const item of shuffled) {
      const cost = item.rarity === ItemRarity.LEGENDARY ? 800 : item.rarity === ItemRarity.EPIC ? 500 : 300
      const rarityColor: Record<string, string> = { rare: '#3498db', epic: '#9b59b6', legendary: '#ffd700' }
      const color = rarityColor[item.rarity] || '#ffffff'

      const btn = this.add.text(cx, yOff, `${item.name} (${item.rarity}) - $${cost}`, {
        fontSize: '16px', color, fontStyle: 'bold', stroke: '#000', strokeThickness: 2,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
      btn.on('pointerover', () => btn.setColor('#ffffff'))
      btn.on('pointerout', () => btn.setColor(color))
      btn.on('pointerdown', () => {
        if (this.player.money >= cost) {
          this.player.addMoney(-cost)
          item.effect(this.player)
          this.addKillFeedMessage(`Bought ${item.name}!`, color, 3000)
          this.audioManager.playSound('purchase')
          btn.setColor('#555555')
          btn.removeInteractive()
        } else {
          this.addKillFeedMessage('Not enough gold!', '#ff0000', 2000)
        }
      })
      uiElements.push(btn)
      yOff += 40
    }

    const closeBtn = this.add.text(cx, cy + 120, '[CLOSE]', {
      fontSize: '18px', color: '#88c0d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
    closeBtn.on('pointerdown', () => {
      uiElements.forEach(e => e.destroy())
    })
    uiElements.push(closeBtn)
  }

  private showBlessingChoice() {
    const blessings = eventSystem.getRandomBlessings()
    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2
    const cy = sh / 2
    const uiElements: Phaser.GameObjects.GameObject[] = []

    this.physics.pause()

    const overlay = this.add.rectangle(cx, cy, sw * 2, sh * 2, 0x000000, 0.6)
      .setScrollFactor(0).setDepth(8000)
    uiElements.push(overlay)

    const panel = this.add.rectangle(cx, cy, 450, 350, 0x0d1b2a, 0.95)
      .setScrollFactor(0).setDepth(8001).setStrokeStyle(2, 0x00d9ff)
    uiElements.push(panel)

    const title = this.add.text(cx, cy - 140, '✨ BLESSING SHRINE', {
      fontSize: '24px', fontStyle: 'bold', color: '#00d9ff', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(title)

    const subtitle = this.add.text(cx, cy - 110, 'Choose one blessing (lasts 5 floors)', {
      fontSize: '14px', color: '#88c0d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(subtitle)

    let yOff = cy - 60
    for (const b of blessings) {
      const colorStr = `#${b.color.toString(16).padStart(6, '0')}`
      const btn = this.add.text(cx, yOff, `${b.icon} ${b.name}`, {
        fontSize: '20px', fontStyle: 'bold', color: colorStr, stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })

      const desc = this.add.text(cx, yOff + 24, b.description, {
        fontSize: '13px', color: '#88c0d0',
      }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
      uiElements.push(desc)

      btn.on('pointerover', () => btn.setScale(1.1))
      btn.on('pointerout', () => btn.setScale(1))
      btn.on('pointerdown', () => {
        eventSystem.activateBlessing(b.id)
        this.addKillFeedMessage(`${b.icon} ${b.name} activated!`, colorStr, 4000)
        this.audioManager.playSound('upgrade')
        uiElements.forEach(e => e.destroy())
        this.physics.resume()
      })
      uiElements.push(btn)
      yOff += 65
    }
  }

  private showCursedChestPrompt() {
    const curse = eventSystem.getRandomCursedPair()
    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2
    const cy = sh / 2
    const uiElements: Phaser.GameObjects.GameObject[] = []

    this.physics.pause()

    const overlay = this.add.rectangle(cx, cy, sw * 2, sh * 2, 0x000000, 0.6)
      .setScrollFactor(0).setDepth(8000)
    uiElements.push(overlay)

    const panel = this.add.rectangle(cx, cy, 420, 280, 0x0d1b2a, 0.95)
      .setScrollFactor(0).setDepth(8001).setStrokeStyle(2, 0xff0000)
    uiElements.push(panel)

    const title = this.add.text(cx, cy - 110, '💀 CURSED CHEST', {
      fontSize: '24px', fontStyle: 'bold', color: '#ff0000', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(title)

    const buffText = this.add.text(cx, cy - 50, `✅ ${curse.buffName}: ${curse.buffDescription}`, {
      fontSize: '16px', color: '#2ecc71', stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(buffText)

    const curseText = this.add.text(cx, cy - 20, `❌ ${curse.curseName}: ${curse.curseDescription}`, {
      fontSize: '16px', color: '#e74c3c', stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(curseText)

    const durationText = this.add.text(cx, cy + 15, 'Lasts 5 floors', {
      fontSize: '13px', color: '#88c0d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(durationText)

    const acceptBtn = this.add.text(cx - 80, cy + 70, 'ACCEPT', {
      fontSize: '20px', fontStyle: 'bold', color: '#2ecc71', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
    acceptBtn.on('pointerdown', () => {
      eventSystem.acceptCurse(curse.id)
      this.addKillFeedMessage(`💀 ${curse.buffName} + ${curse.curseName}!`, '#ff6600', 4000)
      uiElements.forEach(e => e.destroy())
      this.physics.resume()
    })
    uiElements.push(acceptBtn)

    const declineBtn = this.add.text(cx + 80, cy + 70, 'DECLINE', {
      fontSize: '20px', fontStyle: 'bold', color: '#e74c3c', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
    declineBtn.on('pointerdown', () => {
      uiElements.forEach(e => e.destroy())
      this.physics.resume()
    })
    uiElements.push(declineBtn)
  }

  private spawnNPCEncounter(npcType: NPCType, floorNum: number) {
    const config = NPC_CONFIGS[npcType]
    const x = Phaser.Math.Between(400, this.worldWidth - 400)
    const y = Phaser.Math.Between(400, this.worldHeight - 400)

    // NPC visual
    const npc = this.add.circle(x, y, 20, config.color).setDepth(100)
    npc.setStrokeStyle(3, 0xffffff)
    npc.setInteractive({ useHandCursor: true })
    this.npcElements.push(npc)

    const label = this.add.text(x, y - 35, `${config.icon} ${config.name}`, {
      fontSize: '14px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(101)
    this.npcElements.push(label)

    const prompt = this.add.text(x, y + 30, '[Click to interact]', {
      fontSize: '11px', color: '#88c0d0',
    }).setOrigin(0.5).setDepth(101)
    this.npcElements.push(prompt)

    npc.on('pointerdown', () => {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y)
      if (dist > 250) {
        this.addKillFeedMessage('Get closer to interact!', '#ff6600', 2000)
        return
      }
      eventSystem.recordNPCVisit()
      this.showNPCDialogue(npcType, floorNum)
    })
  }

  private showNPCDialogue(npcType: NPCType, floorNum: number) {
    const config = NPC_CONFIGS[npcType]
    const sw = this.scale.width
    const sh = this.scale.height
    const cx = sw / 2
    const cy = sh / 2
    const uiElements: Phaser.GameObjects.GameObject[] = []

    this.physics.pause()

    const overlay = this.add.rectangle(cx, cy, sw * 2, sh * 2, 0x000000, 0.6)
      .setScrollFactor(0).setDepth(8000)
    uiElements.push(overlay)

    const panel = this.add.rectangle(cx, cy, 420, 300, 0x0d1b2a, 0.95)
      .setScrollFactor(0).setDepth(8001).setStrokeStyle(2, config.color)
    uiElements.push(panel)

    const title = this.add.text(cx, cy - 120, `${config.icon} ${config.name}`, {
      fontSize: '22px', fontStyle: 'bold', color: `#${config.color.toString(16).padStart(6, '0')}`, stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
    uiElements.push(title)

    switch (npcType) {
      case 'blacksmith': {
        const repairCost = 50 + floorNum * 5
        const repairBtn = this.add.text(cx, cy - 40, `🔧 Repair Weapon (Full Ammo) - $${repairCost}`, {
          fontSize: '16px', color: '#2ecc71', stroke: '#000', strokeThickness: 2,
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
        repairBtn.on('pointerdown', () => {
          if (this.player.money >= repairCost) {
            this.player.addMoney(-repairCost)
            this.player.reload()
            this.addKillFeedMessage('🔧 Weapon repaired!', '#2ecc71', 3000)
          } else {
            this.addKillFeedMessage('Not enough gold!', '#ff0000', 2000)
          }
        })
        uiElements.push(repairBtn)

        const upgradeCost = 200 + floorNum * 10
        const upgradeBtn = this.add.text(cx, cy + 10, `⬆️ Upgrade Weapon (+5% damage) - $${upgradeCost}`, {
          fontSize: '16px', color: '#f39c12', stroke: '#000', strokeThickness: 2,
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
        upgradeBtn.on('pointerdown', () => {
          if (this.player.money >= upgradeCost) {
            this.player.addMoney(-upgradeCost)
            this.player.shopDamageBonus += 5
            this.addKillFeedMessage('⬆️ Weapon upgraded! +5% damage', '#f39c12', 3000)
          } else {
            this.addKillFeedMessage('Not enough gold!', '#ff0000', 2000)
          }
        })
        uiElements.push(upgradeBtn)
        break
      }
      case 'oracle': {
        // Preview next 3 floors
        const currentFloor = this.floorManager.getCurrentFloorNumber()
        let previewY = cy - 50
        for (let i = 1; i <= 3; i++) {
          const futureFloor = currentFloor + i
          const theme = getThemeForFloor(futureFloor)
          const isBoss = futureFloor % 10 === 0
          const info = `Floor ${futureFloor}: ${theme?.name || 'Unknown'}${isBoss ? ' [BOSS]' : ''}`
          const previewText = this.add.text(cx, previewY, info, {
            fontSize: '16px', color: isBoss ? '#ff0000' : '#88c0d0', stroke: '#000', strokeThickness: 2,
          }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
          uiElements.push(previewText)
          previewY += 30
        }
        break
      }
      case 'bounty_hunter': {
        const enemyTypes = ['grunt', 'scout', 'tank', 'sniper', 'berserker', 'assassin']
        const bounty = eventSystem.generateBounty(floorNum, enemyTypes)
        const bountyText = this.add.text(cx, cy - 40, `Kill ${bounty.targetCount} ${bounty.targetType}s in ${bounty.floorsRemaining} floors`, {
          fontSize: '16px', color: '#f39c12', stroke: '#000', strokeThickness: 2,
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
        uiElements.push(bountyText)
        const rewardText = this.add.text(cx, cy, `Reward: $${bounty.goldReward} + ${bounty.materialReward.amount} ${bounty.materialReward.type}s`, {
          fontSize: '14px', color: '#2ecc71',
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
        uiElements.push(rewardText)
        const acceptBtn = this.add.text(cx, cy + 50, '[ACCEPT BOUNTY]', {
          fontSize: '18px', fontStyle: 'bold', color: '#ffd700', stroke: '#000', strokeThickness: 3,
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
        acceptBtn.on('pointerdown', () => {
          eventSystem.acceptBounty(bounty)
          this.addKillFeedMessage(`🎯 Bounty accepted: Kill ${bounty.targetCount} ${bounty.targetType}s!`, '#ffd700', 5000)
          uiElements.forEach(e => e.destroy())
          this.physics.resume()
        })
        uiElements.push(acceptBtn)
        break
      }
      default: {
        const desc = this.add.text(cx, cy - 20, config.description, {
          fontSize: '16px', color: '#88c0d0',
        }).setOrigin(0.5).setScrollFactor(0).setDepth(8002)
        uiElements.push(desc)
        break
      }
    }

    const closeBtn = this.add.text(cx, cy + 120, '[CLOSE]', {
      fontSize: '18px', color: '#88c0d0',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8002).setInteractive({ useHandCursor: true })
    closeBtn.on('pointerdown', () => {
      uiElements.forEach(e => e.destroy())
      this.physics.resume()
    })
    uiElements.push(closeBtn)
  }

  // ═══════════════════════════════════════════════════════════════
  // EVOLUTION UPDATE: Kill Streak Announcements
  // ═══════════════════════════════════════════════════════════════

  private showKillStreakAnnouncement(streak: number) {
    const milestones: Record<number, { text: string; color: string; size: string }> = {
      2: { text: 'DOUBLE KILL', color: '#2ecc71', size: '28px' },
      3: { text: 'TRIPLE KILL', color: '#3498db', size: '32px' },
      5: { text: 'RAMPAGE', color: '#9b59b6', size: '36px' },
      8: { text: 'DOMINATING', color: '#e74c3c', size: '40px' },
      10: { text: 'UNSTOPPABLE', color: '#ff6600', size: '44px' },
      15: { text: 'GODLIKE', color: '#ff0000', size: '48px' },
      20: { text: 'LEGENDARY', color: '#ffd700', size: '52px' },
    }

    const milestone = milestones[streak]
    if (!milestone) return

    const sw = this.scale.width
    const sh = this.scale.height

    const text = this.add.text(sw / 2, sh / 3, milestone.text, {
      fontSize: milestone.size,
      fontStyle: 'bold',
      color: milestone.color,
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8000).setScale(0)

    this.tweens.add({
      targets: text,
      scale: 1.3,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: text,
          scale: 1,
          alpha: 0,
          y: text.y - 50,
          duration: 1200,
          ease: 'Cubic.easeOut',
          onComplete: () => text.destroy(),
        })
      },
    })

    // Screen effects for higher streaks
    if (streak >= 5) {
      this.visualEffects?.screenFlash(parseInt(milestone.color.replace('#', '0x')), 0.2, 150)
    }
    if (streak >= 10) {
      this.visualEffects?.shakeScreen('medium')
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // EVOLUTION UPDATE: Boss Intro Sequence
  // ═══════════════════════════════════════════════════════════════

  private showBossIntro(bossConfig: any) {
    const sw = this.scale.width
    const sh = this.scale.height

    // Pause physics briefly
    this.physics.pause()

    // Dark vignette
    const vignette = this.add.rectangle(sw / 2, sh / 2, sw * 2, sh * 2, 0x000000, 0)
      .setScrollFactor(0).setDepth(9990)

    this.tweens.add({
      targets: vignette,
      fillAlpha: 0.7,
      duration: 300,
      yoyo: true,
      hold: 1200,
      ease: 'Cubic.easeInOut',
      onComplete: () => vignette.destroy(),
    })

    // Camera zoom
    this.cameras.main.zoomTo(1.3, 300)
    this.time.delayedCall(1500, () => {
      this.cameras.main.zoomTo(1, 300)
    })

    // Boss name card
    const nameCard = this.add.text(sw / 2, sh / 2 - 30, bossConfig.name || 'BOSS', {
      fontSize: '56px', fontStyle: 'bold', color: '#ff6600',
      stroke: '#000', strokeThickness: 8,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9991).setAlpha(0).setScale(0.5)

    this.tweens.add({
      targets: nameCard,
      alpha: 1,
      scale: 1.2,
      duration: 400,
      delay: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.time.delayedCall(800, () => {
          this.tweens.add({
            targets: nameCard,
            alpha: 0,
            scale: 1.5,
            duration: 300,
            onComplete: () => nameCard.destroy(),
          })
        })
      },
    })

    // Ability text
    const abilityText = this.add.text(sw / 2, sh / 2 + 30, bossConfig.specialAbility || '', {
      fontSize: '20px', color: '#ff9900', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9991).setAlpha(0)

    this.tweens.add({
      targets: abilityText,
      alpha: 1,
      duration: 300,
      delay: 500,
      onComplete: () => {
        this.time.delayedCall(800, () => {
          this.tweens.add({
            targets: abilityText,
            alpha: 0, duration: 300,
            onComplete: () => abilityText.destroy(),
          })
        })
      },
    })

    // Screen effects
    this.cameras.main.shake(200, 0.01)
    this.visualEffects?.screenFlash(0xff0000, 0.3, 200)

    // Resume after intro
    this.time.delayedCall(1500, () => {
      this.physics.resume()
    })
  }

  // ═══════════════════════════════════════════════════════════════
  // EVOLUTION UPDATE: Floor Clear Celebration
  // ═══════════════════════════════════════════════════════════════

  private showFloorClearCelebration(floorNum: number) {
    const sw = this.scale.width
    const sh = this.scale.height

    // "FLOOR CLEARED" text
    const text = this.add.text(sw / 2, sh / 2 - 40, `FLOOR ${floorNum} CLEARED!`, {
      fontSize: '42px', fontStyle: 'bold', color: '#2ecc71',
      stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8000).setScale(0)

    this.tweens.add({
      targets: text,
      scale: 1.2,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: text,
          alpha: 0,
          y: text.y - 60,
          duration: 1500,
          ease: 'Cubic.easeOut',
          onComplete: () => text.destroy(),
        })
      },
    })

    // Stats summary
    const statsText = this.add.text(sw / 2, sh / 2 + 20,
      `Kills: ${this.enemiesKilled} | Gold: $${this.runStats.totalMoney} | Combo: ${this.runStats.highestCombo}x`, {
      fontSize: '18px', color: '#88c0d0', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(8000).setAlpha(0)

    this.tweens.add({
      targets: statsText,
      alpha: 1,
      duration: 300,
      delay: 200,
      onComplete: () => {
        this.tweens.add({
          targets: statsText,
          alpha: 0,
          duration: 1200,
          delay: 800,
          onComplete: () => statsText.destroy(),
        })
      },
    })

    // Particle explosion (green)
    for (let i = 0; i < 30; i++) {
      const angle = (i / 30) * Math.PI * 2
      const speed = Phaser.Math.Between(80, 200)
      const colors = [0x2ecc71, 0x27ae60, 0xf1c40f, 0x3498db]
      const p = this.add.circle(sw / 2, sh / 2, Phaser.Math.Between(3, 7), Phaser.Math.RND.pick(colors))
        .setScrollFactor(0).setDepth(8000)

      this.tweens.add({
        targets: p,
        x: sw / 2 + Math.cos(angle) * speed,
        y: sh / 2 + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0,
        duration: Phaser.Math.Between(600, 1000),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      })
    }

    // Green screen flash
    this.visualEffects?.screenFlash(0x2ecc71, 0.3, 200)
  }
}
