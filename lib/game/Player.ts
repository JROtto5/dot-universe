import * as Phaser from 'phaser'
import { WeaponSystem, WeaponType } from './Weapon'
import { SkillTreeManager } from './SkillTree'
import { ShopManager } from './ShopSystem'
import { crossGameSynergy } from './CrossGameSynergy'
import { weaponMastery } from './WeaponMastery'
import { ArtifactDefinition, ArtifactEffect } from './ItemSystem'
import { elementalSystem, ELEMENT_CONFIGS } from './ElementalSystem'
import { prestigeSystem } from './PrestigeSystem'
import { companionSystem } from './CompanionSystem'
import { craftingSystem } from './CraftingSystem'
import { eventSystem } from './EventSystem'
import { cosmeticSystem } from './CosmeticSystem'

/** Delay before an empty magazine refills on its own. */
const AUTO_RELOAD_MS = 900

export default class Player extends Phaser.Physics.Arcade.Sprite {
  /** Touch play: where the player aims (world coords). Null means follow the mouse pointer. */
  public aimTarget: { x: number; y: number } | null = null

  public health = 100
  public maxHealth = 100
  public money = 0
  public xp = 0
  public level = 1

  public currentAmmo = 30
  public maxAmmo = 30
  public skillPoints = 0

  private baseSpeed = 250 // FAST: Increased from 200
  public speed = 250
  private readonly MAX_SPEED = 800 // Absolute max speed cap to prevent velocity bugs
  private currentWeapon = 2 // ROGUELIKE: Always shotgun!
  private weaponSystem: WeaponSystem
  public skillTree: SkillTreeManager
  private shopManager: ShopManager | null = null

  // Shop bonuses (cached for performance) - public for item effects
  public shopDamageBonus = 0
  public shopFireRateBonus = 0
  public shopAmmoBonus = 0
  public shopHealthBonus = 0
  public shopSpeedBonus = 0
  public shopCritBonus = 0
  public shopMoneyBonus = 0
  public shopXPBonus = 0

  // Cross-game synergy bonus from Dot Clicker
  public clickerSynergyBonus = 0

  // Class bonuses
  public classDamageBonus = 0
  public classFireRateBonus = 0
  public playerClass: any = null
  public currentWeaponIndex = 0

  // Floor modifier effects (applied per floor)
  public modifierEffects: Record<string, any> = {}
  // Item set bonus effects
  public activeSetEffects: Record<string, any> = {}
  // Class weapon pool (indices into weapons array)
  public classWeapons: number[] = []
  // Healing blocked (challenge mode: healingAllowed=false)
  public healingBlocked = false

  // ═══════════════════════════════════════════════════════════════
  // PRESTIGE & COMPANION BONUSES
  // ═══════════════════════════════════════════════════════════════
  public prestigeDamageBonus = 0
  public prestigeCritBonus = 0
  public prestigeHPBonus = 0
  public prestigeRegenPerSec = 0
  public prestigeStartingMoney = 0
  public prestigeShopDiscount = 0
  public prestigeItemRarityBonus = 0
  public prestigeCDRBonus = 0
  public prestigeHasExtraLife = false
  private prestigeExtraLifeUsed = false
  private lastPrestigeRegenTick = 0
  public companionSpeedBonus = 0

  // ═══════════════════════════════════════════════════════════════
  // CRAFTING & BLESSING BONUSES (Evolution Update)
  // ═══════════════════════════════════════════════════════════════
  public craftingDamageBonus = 0
  public craftingFireRateBonus = 0
  public craftingAmmoBonus = 0
  public craftingCritBonus = 0
  public craftingSpeedBonus = 0
  public craftingLifestealBonus = 0
  public blessingDamageBonus = 0
  public blessingSpeedBonus = 0
  public blessingFireRateBonus = 0
  public blessingGoldBonus = 0
  public blessingHPBonus = 0
  public blessingCritBonus = 0
  public blessingLifestealBonus = 0

  // ═══════════════════════════════════════════════════════════════
  // ARTIFACT SYSTEM
  // ═══════════════════════════════════════════════════════════════
  public equippedArtifact: ArtifactDefinition | null = null
  public artifactInventory: ArtifactDefinition[] = []
  private artifactShotCounter = 0
  private artifactKillCounter = 0
  private artifactKillTimes: number[] = []
  private artifactTimerLast = 0
  private artifactReviveUsed = false

  // Abilities
  private hasDash = false
  private hasShield = false
  private hasTimeSlow = false
  private shieldHits = 0
  private timeSlowActive = false
  private timeSlowEnd = 0
  private dashCooldown = 0
  private shieldCooldown = 0
  private timeSlowCooldown = 0

  // NEW ABILITIES (Keys 4-9)
  private hasExplosiveRounds = false
  private explosiveRoundsActive = false
  private explosiveRoundsShots = 0
  private explosiveRoundsCooldown = 0

  private hasBerserk = false
  private berserkActive = false
  private berserkEnd = 0
  private berserkCooldown = 0

  private hasTeleport = false
  private teleportCooldown = 0

  private hasLifeDrain = false
  private lifeDrainActive = false
  private lifeDrainEnd = 0
  private lifeDrainCooldown = 0

  private hasBulletTime = false
  private bulletTimeActive = false
  private bulletTimeEnd = 0
  private bulletTimeCooldown = 0

  private hasOrbitalStrike = false
  private orbitalStrikeCooldown = 0

  // Base weapon stats (immutable - used to calculate actual values with bonuses)
  private readonly BASE_WEAPONS: WeaponType[] = [
    { name: 'Pistol', damage: 20, fireRate: 300, ammo: 30, maxAmmo: 30 },
    { name: 'SMG', damage: 15, fireRate: 100, ammo: 50, maxAmmo: 50 },
    { name: 'Shotgun', damage: 40, fireRate: 600, ammo: 8, maxAmmo: 8 },
    { name: 'Sniper', damage: 150, fireRate: 1200, ammo: 5, maxAmmo: 5 },
    { name: 'Laser', damage: 35, fireRate: 150, ammo: 40, maxAmmo: 40 },
    { name: 'Rocket', damage: 200, fireRate: 1500, ammo: 3, maxAmmo: 3 },
    { name: 'Minigun', damage: 12, fireRate: 50, ammo: 100, maxAmmo: 100 },
    { name: 'Plasma', damage: 80, fireRate: 800, ammo: 15, maxAmmo: 15 },
  ]

  public weapons: WeaponType[] = [
    { name: 'Pistol', damage: 20, fireRate: 300, ammo: 30, maxAmmo: 30 },
    { name: 'SMG', damage: 15, fireRate: 100, ammo: 50, maxAmmo: 50 },
    { name: 'Shotgun', damage: 40, fireRate: 600, ammo: 8, maxAmmo: 8 },
    { name: 'Sniper', damage: 150, fireRate: 1200, ammo: 5, maxAmmo: 5 },
    { name: 'Laser', damage: 35, fireRate: 150, ammo: 40, maxAmmo: 40 },
    { name: 'Rocket', damage: 200, fireRate: 1500, ammo: 3, maxAmmo: 3 },
    { name: 'Minigun', damage: 12, fireRate: 50, ammo: 100, maxAmmo: 100 },
    { name: 'Plasma', damage: 80, fireRate: 800, ammo: 15, maxAmmo: 15 },
  ]

  // Power-up states
  private damageBoostActive = false
  private damageBoostEnd = 0
  private speedBoostActive = false
  private speedBoostEnd = 0
  private invincibilityActive = false
  private invincibilityEnd = 0
  private multiShotActive = false
  private multiShotEnd = 0
  private rapidFireActive = false
  private rapidFireEnd = 0

  // New power-up states
  private magnetActive = false
  private magnetEnd = 0
  private freezeActive = false
  private freezeEnd = 0
  private xpBoostActive = false
  private xpBoostEnd = 0
  private goldRushActive = false
  private goldRushEnd = 0
  private regenActive = false
  private regenEnd = 0
  private regenAmount = 0
  private lastRegenTick = 0

  // ═══════════════════════════════════════════════════════════════
  // LEGENDARY POWER-UP STATES
  // ═══════════════════════════════════════════════════════════════
  private meteorStormActive = false
  private meteorStormEnd = 0
  private titanModeActive = false
  private titanModeEnd = 0
  private laserBeamActive = false
  private laserBeamEnd = 0
  private blackHoleActive = false
  private blackHoleEnd = 0
  private chainLightningActive = false
  private chainLightningEnd = 0
  private shadowCloneActive = false
  private shadowCloneEnd = 0
  private berserkerRageActive = false
  private berserkerRageEnd = 0
  private timeStopActive = false
  private timeStopEnd = 0
  private originalScale = 1

  private lastShot = 0
  private aimLine!: Phaser.GameObjects.Line
  private powerUpIndicators: Phaser.GameObjects.Container

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    weaponSystem: WeaponSystem
  ) {
    super(scene, x, y, '')

    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.weaponSystem = weaponSystem
    this.skillTree = new SkillTreeManager()

    // Create player visual
    this.createVisual()

    // Set up physics
    this.setCollideWorldBounds(true)
    this.setSize(32, 32)

    // Create aim line
    this.aimLine = scene.add.line(0, 0, 0, 0, 0, 0, 0xff0000, 0.3)
    this.aimLine.setOrigin(0, 0)
    this.aimLine.setLineWidth(2)

    // Power-up indicators container
    this.powerUpIndicators = scene.add.container(0, 0).setDepth(100)
  }

  private createVisual() {
    const graphics = this.scene.make.graphics({ x: 0, y: 0 }, false)

    // Get active cosmetic skin
    let bodyColor = 0x3498db
    let eyeColor = 0xffffff
    let outlineColor = 0x2980b9
    let shape: 'circle' | 'diamond' | 'hexagon' | 'star' = 'circle'
    let glowColor: number | undefined

    try {
      const skin = cosmeticSystem.getActivePlayerSkin()
      bodyColor = skin.bodyColor
      eyeColor = skin.eyeColor
      outlineColor = skin.outlineColor
      shape = skin.shape
      glowColor = skin.glowColor
    } catch (e) { /* use defaults */ }

    // Use unique texture key to avoid caching stale skins
    const texKey = `player_${bodyColor.toString(16)}_${shape}`

    // Outline
    graphics.fillStyle(outlineColor, 1)
    if (shape === 'circle') {
      graphics.fillCircle(16, 16, 16)
    } else if (shape === 'diamond') {
      graphics.fillPoints([{ x: 16, y: 0 }, { x: 32, y: 16 }, { x: 16, y: 32 }, { x: 0, y: 16 }], true)
    } else if (shape === 'hexagon') {
      const pts = []
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2
        pts.push({ x: 16 + Math.cos(a) * 16, y: 16 + Math.sin(a) * 16 })
      }
      graphics.fillPoints(pts, true)
    } else if (shape === 'star') {
      const pts = []
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2
        const r = i % 2 === 0 ? 16 : 8
        pts.push({ x: 16 + Math.cos(a) * r, y: 16 + Math.sin(a) * r })
      }
      graphics.fillPoints(pts, true)
    }

    // Body (inner)
    graphics.fillStyle(bodyColor, 1)
    if (shape === 'circle') {
      graphics.fillCircle(16, 16, 13)
    } else if (shape === 'diamond') {
      graphics.fillPoints([{ x: 16, y: 3 }, { x: 29, y: 16 }, { x: 16, y: 29 }, { x: 3, y: 16 }], true)
    } else if (shape === 'hexagon') {
      const pts = []
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2
        pts.push({ x: 16 + Math.cos(a) * 13, y: 16 + Math.sin(a) * 13 })
      }
      graphics.fillPoints(pts, true)
    } else if (shape === 'star') {
      const pts = []
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2
        const r = i % 2 === 0 ? 13 : 6
        pts.push({ x: 16 + Math.cos(a) * r, y: 16 + Math.sin(a) * r })
      }
      graphics.fillPoints(pts, true)
    }

    // Eyes
    graphics.fillStyle(eyeColor, 1)
    graphics.fillCircle(12, 12, 3)
    graphics.fillCircle(20, 12, 3)

    // Pupils
    graphics.fillStyle(0x000000, 1)
    graphics.fillCircle(12, 12, 1.5)
    graphics.fillCircle(20, 12, 1.5)

    graphics.generateTexture(texKey, 32, 32)
    graphics.destroy()

    this.setTexture(texKey)

    // Apply glow tint if skin has one
    if (glowColor) {
      this.setTint(glowColor)
    }
  }

  /** analog: the input is already a vector of length <= 1 (touch stick), so skip the diagonal scaling. */
  move(directionX: number, directionY: number, analog = false) {
    // Update power-ups
    this.updatePowerUps()

    // Update abilities
    this.updateAbilities()

    // Safety check: clamp speed to prevent runaway velocity
    if (this.speed > this.MAX_SPEED || !isFinite(this.speed)) {
      this.speed = this.MAX_SPEED
    }
    if (this.speed < 0) {
      this.speed = this.baseSpeed
    }

    // Normalize diagonal movement
    if (!analog && directionX !== 0 && directionY !== 0) {
      directionX *= 0.707
      directionY *= 0.707
    }

    const velocityX = directionX * this.speed
    const velocityY = directionY * this.speed

    // Safety check: prevent NaN or Infinity velocities
    if (!isFinite(velocityX) || !isFinite(velocityY)) {
      this.setVelocity(0, 0)
      return
    }

    this.setVelocity(velocityX, velocityY)

    // Emit trail particle if cosmetic trail is equipped and player is moving
    if (directionX !== 0 || directionY !== 0) {
      try {
        const trail = cosmeticSystem.getActiveTrailEffect()
        if (trail.particleSize > 0 && trail.color !== 0x000000) {
          const particle = this.scene.add.circle(
            this.x - velocityX * 0.02 + (Math.random() - 0.5) * 8,
            this.y - velocityY * 0.02 + (Math.random() - 0.5) * 8,
            trail.particleSize, trail.color, 0.6
          )
          this.scene.tweens.add({
            targets: particle, alpha: 0, scale: 0.3, duration: 400,
            onComplete: () => particle.destroy()
          })
        }
      } catch (e) { /* ignore trail errors */ }
    }

    // Update aim line
    const pointer = this.scene.input.activePointer
    const worldX = this.aimTarget ? this.aimTarget.x : pointer.worldX
    const worldY = this.aimTarget ? this.aimTarget.y : pointer.worldY

    this.aimLine.setTo(this.x, this.y, worldX, worldY)

    // Rotate player to face cursor
    const angle = Phaser.Math.Angle.Between(this.x, this.y, worldX, worldY)
    this.setRotation(angle + Math.PI / 2)
  }

  private autoReloadPending = false

  private startAutoReload() {
    if (this.autoReloadPending || !this.scene) return
    this.autoReloadPending = true

    const scene = this.scene
    const label = scene.add.text(this.x, this.y - 42, 'RELOADING', {
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#f39c12',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(5000)
    const follow = () => { if (label.active) label.setPosition(this.x, this.y - 42) }
    scene.events.on('update', follow)

    scene.time.delayedCall(AUTO_RELOAD_MS, () => {
      this.autoReloadPending = false
      scene.events.off('update', follow)
      label.destroy()
      if (this.active && this.currentAmmo <= 0 && !this.isDead()) this.reload()
    })
  }

  reload() {
    const weapon = this.weapons[this.currentWeapon]

    if (this.currentAmmo < weapon.maxAmmo) {
      this.currentAmmo = weapon.maxAmmo
      this.maxAmmo = weapon.maxAmmo

      // Message
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gameEvent', {
          detail: {
            type: 'message',
            data: { text: 'Reloaded!', type: 'success' }
          }
        }))
      }
    }
  }

  switchWeapon(index: number) {
    // Switch within class weapon pool (keys 1-3 map to pool indices 0-2)
    if (this.classWeapons.length === 0) return
    if (index < 0 || index >= this.classWeapons.length) return
    const weaponIndex = this.classWeapons[index]
    if (weaponIndex < 0 || weaponIndex >= this.weapons.length) return

    this.currentWeapon = weaponIndex
    this.currentAmmo = this.weapons[weaponIndex].maxAmmo
    this.maxAmmo = this.weapons[weaponIndex].maxAmmo

    this.emitMessage(`Switched to ${this.weapons[weaponIndex].name}`, 'success')
  }

  getCurrentWeaponName(): string {
    return this.weapons[this.currentWeapon].name
  }

  getCurrentWeapon(): number {
    return this.currentWeapon
  }

  setCurrentWeapon(weaponIndex: number) {
    this.currentWeapon = weaponIndex
  }

  isDead(): boolean {
    return this.health <= 0
  }

  // POWER-UP METHODS
  heal(amount: number) {
    if (this.healingBlocked) return
    this.health = Math.min(this.maxHealth, this.health + amount)
  }

  addAmmo(amount: number) {
    const weapon = this.weapons[this.currentWeapon]
    this.currentAmmo = Math.min(weapon.maxAmmo, this.currentAmmo + amount)
  }

  activateDamageBoost(duration: number) {
    // Don't stack - just extend duration if already active
    this.damageBoostActive = true
    this.damageBoostEnd = Math.max(this.damageBoostEnd, this.scene.time.now + duration)
    this.setTint(0xff6b6b)
  }

  activateSpeedBoost(duration: number) {
    // Don't stack - just extend duration if already active
    if (!this.speedBoostActive) {
      this.speedBoostActive = true
      // Store the speed multiplier flag, don't directly modify speed
    }
    this.speedBoostEnd = Math.max(this.speedBoostEnd, this.scene.time.now + duration)
  }

  activateInvincibility(duration: number) {
    // Don't stack - just extend duration
    this.invincibilityActive = true
    this.invincibilityEnd = Math.max(this.invincibilityEnd, this.scene.time.now + duration)
    this.setAlpha(0.7)
  }

  activateMultiShot(duration: number) {
    // Don't stack - just extend duration
    this.multiShotActive = true
    this.multiShotEnd = Math.max(this.multiShotEnd, this.scene.time.now + duration)
  }

  activateRapidFire(duration: number) {
    // Don't stack - just extend duration
    this.rapidFireActive = true
    this.rapidFireEnd = Math.max(this.rapidFireEnd, this.scene.time.now + duration)
  }

  activateMagnet(duration: number) {
    const wasActive = this.magnetActive
    this.magnetActive = true
    this.magnetEnd = Math.max(this.magnetEnd, this.scene.time.now + duration)
    if (!wasActive) {
      this.emitMessage('🧲 MAGNET ACTIVATED!', 'success')
    }
  }

  activateFreeze(duration: number) {
    const wasActive = this.freezeActive
    this.freezeActive = true
    this.freezeEnd = Math.max(this.freezeEnd, this.scene.time.now + duration)
    // Emit event for GameScene to freeze enemies
    this.scene.events.emit('freezeEnemies', { duration })
    if (!wasActive) {
      this.emitMessage('❄️ ENEMIES FROZEN!', 'success')
    }
  }

  activateXPBoost(duration: number) {
    const wasActive = this.xpBoostActive
    this.xpBoostActive = true
    this.xpBoostEnd = Math.max(this.xpBoostEnd, this.scene.time.now + duration)
    if (!wasActive) {
      this.emitMessage('✨ DOUBLE XP!', 'success')
    }
  }

  activateGoldRush(duration: number) {
    const wasActive = this.goldRushActive
    this.goldRushActive = true
    this.goldRushEnd = Math.max(this.goldRushEnd, this.scene.time.now + duration)
    if (!wasActive) {
      this.emitMessage('💰 GOLD RUSH!', 'warning')
    }
  }

  activateNuke() {
    // Emit event for GameScene to handle the nuke
    this.scene.events.emit('nukeActivated')
    this.scene.cameras.main.flash(500, 255, 255, 255)
    this.scene.cameras.main.shake(300, 0.01)
    this.emitMessage('☢️ NUKE ACTIVATED!', 'danger')
  }

  activateRegen(duration: number, healPerSecond: number) {
    const wasActive = this.regenActive
    this.regenActive = true
    this.regenEnd = Math.max(this.regenEnd, this.scene.time.now + duration)
    this.regenAmount = healPerSecond
    this.lastRegenTick = this.scene.time.now
    if (!wasActive) {
      this.emitMessage('💗 REGENERATION ACTIVE!', 'success')
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // LEGENDARY POWER-UP ACTIVATION METHODS
  // ═══════════════════════════════════════════════════════════════

  activateMeteorStorm(duration: number) {
    this.meteorStormActive = true
    this.meteorStormEnd = Math.max(this.meteorStormEnd, this.scene.time.now + duration)
    // Emit event for GameScene to spawn meteors
    this.scene.events.emit('meteorStormActivated', { duration })
    this.scene.cameras.main.shake(500, 0.005)
  }

  activateTitanMode(duration: number) {
    if (!this.titanModeActive) {
      this.originalScale = this.scale
      this.setScale(2.5) // Become a TITAN!
    }
    this.titanModeActive = true
    this.titanModeEnd = Math.max(this.titanModeEnd, this.scene.time.now + duration)
    this.setTint(0x8b4513) // Brown titan color
    // Massive damage boost
    this.activateDamageBoost(duration)
    // Invincibility while titan
    this.activateInvincibility(duration)
  }

  activateLaserBeam(duration: number) {
    this.laserBeamActive = true
    this.laserBeamEnd = Math.max(this.laserBeamEnd, this.scene.time.now + duration)
    // Emit event for GameScene to create continuous laser
    this.scene.events.emit('laserBeamActivated', { duration })
    this.setTint(0x00ff00)
  }

  activateBlackHole(duration: number) {
    this.blackHoleActive = true
    this.blackHoleEnd = Math.max(this.blackHoleEnd, this.scene.time.now + duration)
    // Emit event for GameScene to pull enemies to center
    this.scene.events.emit('blackHoleActivated', { duration, x: this.x, y: this.y })
    this.scene.cameras.main.flash(300, 75, 0, 130)
  }

  activateChainLightning(duration: number) {
    this.chainLightningActive = true
    this.chainLightningEnd = Math.max(this.chainLightningEnd, this.scene.time.now + duration)
    // Emit event for GameScene to enable chain lightning on hits
    this.scene.events.emit('chainLightningActivated', { duration })
    this.setTint(0x00ffff)
  }

  activateShadowClone(duration: number) {
    this.shadowCloneActive = true
    this.shadowCloneEnd = Math.max(this.shadowCloneEnd, this.scene.time.now + duration)
    // Emit event for GameScene to create AI clone
    this.scene.events.emit('shadowCloneActivated', { duration, x: this.x, y: this.y })
  }

  activateBerserkerRage(duration: number) {
    this.berserkerRageActive = true
    this.berserkerRageEnd = Math.max(this.berserkerRageEnd, this.scene.time.now + duration)
    // Triple damage, double speed, unlimited ammo
    this.activateDamageBoost(duration)
    this.activateSpeedBoost(duration)
    this.activateRapidFire(duration)
    // Unlimited ammo effect (max out ammo every frame)
    this.currentAmmo = 9999
    this.setTint(0xff0000)
    this.scene.cameras.main.flash(200, 255, 0, 0)
  }

  activateTimeStop(duration: number) {
    this.timeStopActive = true
    this.timeStopEnd = Math.max(this.timeStopEnd, this.scene.time.now + duration)
    // Complete time freeze (0 time scale for everything except player)
    this.scene.events.emit('timeStopActivated', { duration })
    this.scene.cameras.main.flash(200, 255, 255, 255)
    // Visual effect - white tint on everything
    this.setTint(0xffffff)
  }

  // Legendary power-up getters
  isMeteorStormActive(): boolean { return this.meteorStormActive }
  isTitanModeActive(): boolean { return this.titanModeActive }
  isLaserBeamActive(): boolean { return this.laserBeamActive }
  isBlackHoleActive(): boolean { return this.blackHoleActive }
  isChainLightningActive(): boolean { return this.chainLightningActive }
  isShadowCloneActive(): boolean { return this.shadowCloneActive }
  isBerserkerRageActive(): boolean { return this.berserkerRageActive }
  isTimeStopActive(): boolean { return this.timeStopActive }

  // Getters for new power-ups
  isMagnetActive(): boolean { return this.magnetActive }
  isFreezeActive(): boolean { return this.freezeActive }
  isXPBoostActive(): boolean { return this.xpBoostActive }
  isGoldRushActive(): boolean { return this.goldRushActive }

  updatePowerUps() {
    const currentTime = this.scene.time.now

    // Check damage boost
    if (this.damageBoostActive && currentTime >= this.damageBoostEnd) {
      this.damageBoostActive = false
      if (!this.invincibilityActive) this.clearTint()
    }

    // Check speed boost - recalculate speed every frame while active
    if (this.speedBoostActive) {
      if (currentTime >= this.speedBoostEnd) {
        this.speedBoostActive = false
      }
      this.recalculateSpeed()
    }

    // Check invincibility
    if (this.invincibilityActive && currentTime >= this.invincibilityEnd) {
      this.invincibilityActive = false
      this.setAlpha(1)
    }

    // Check multi-shot
    if (this.multiShotActive && currentTime >= this.multiShotEnd) {
      this.multiShotActive = false
    }

    // Check rapid fire
    if (this.rapidFireActive && currentTime >= this.rapidFireEnd) {
      this.rapidFireActive = false
    }

    // Check magnet
    if (this.magnetActive && currentTime >= this.magnetEnd) {
      this.magnetActive = false
    }

    // Check freeze
    if (this.freezeActive && currentTime >= this.freezeEnd) {
      this.freezeActive = false
    }

    // Check XP boost
    if (this.xpBoostActive && currentTime >= this.xpBoostEnd) {
      this.xpBoostActive = false
    }

    // Check gold rush
    if (this.goldRushActive && currentTime >= this.goldRushEnd) {
      this.goldRushActive = false
    }

    // Handle regen tick (heal every second)
    if (this.regenActive) {
      if (currentTime >= this.regenEnd) {
        this.regenActive = false
      } else if (currentTime - this.lastRegenTick >= 1000) {
        this.health = Math.min(this.maxHealth, this.health + this.regenAmount)
        this.lastRegenTick = currentTime
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // LEGENDARY POWER-UP EXPIRATION CHECKS
    // ═══════════════════════════════════════════════════════════════

    // Check meteor storm
    if (this.meteorStormActive && currentTime >= this.meteorStormEnd) {
      this.meteorStormActive = false
    }

    // Check titan mode
    if (this.titanModeActive && currentTime >= this.titanModeEnd) {
      this.titanModeActive = false
      this.setScale(this.originalScale) // Return to normal size
      this.clearTint()
    }

    // Check laser beam
    if (this.laserBeamActive && currentTime >= this.laserBeamEnd) {
      this.laserBeamActive = false
      this.clearTint()
    }

    // Check black hole
    if (this.blackHoleActive && currentTime >= this.blackHoleEnd) {
      this.blackHoleActive = false
    }

    // Check chain lightning
    if (this.chainLightningActive && currentTime >= this.chainLightningEnd) {
      this.chainLightningActive = false
      this.clearTint()
    }

    // Check shadow clone
    if (this.shadowCloneActive && currentTime >= this.shadowCloneEnd) {
      this.shadowCloneActive = false
      this.scene.events.emit('shadowCloneDeactivated')
    }

    // Check berserker rage
    if (this.berserkerRageActive && currentTime >= this.berserkerRageEnd) {
      this.berserkerRageActive = false
      this.clearTint()
      // Reset ammo to normal max
      const weapon = this.weapons[this.currentWeapon]
      this.currentAmmo = Math.min(this.currentAmmo, weapon.maxAmmo)
    }

    // Check time stop
    if (this.timeStopActive && currentTime >= this.timeStopEnd) {
      this.timeStopActive = false
      this.scene.events.emit('timeStopDeactivated')
      this.clearTint()
    }

    // Berserker rage keeps ammo full
    if (this.berserkerRageActive) {
      this.currentAmmo = 9999
    }
  }

  isInvincible(): boolean {
    return this.invincibilityActive
  }

  // SKILL TREE INTEGRATION
  applySkillBonuses() {
    // Update max health
    const healthBonus = this.skillTree.getTotalBonus('health')
    this.maxHealth = 100 + healthBonus + this.shopHealthBonus

    // Update speed
    this.recalculateSpeed()
  }

  // PRESTIGE SYSTEM: Load prestige bonuses at game start
  loadPrestigeBonuses() {
    try {
      this.prestigeDamageBonus = prestigeSystem.getTalentBonus('damagePercent') / 100
      this.prestigeCritBonus = prestigeSystem.getTalentBonus('critPercent') / 100
      this.prestigeHPBonus = prestigeSystem.getTalentBonus('hpPercent') / 100
      this.prestigeRegenPerSec = prestigeSystem.getTalentBonus('regenPerSec')
      this.prestigeStartingMoney = prestigeSystem.getTalentBonus('startingMoney')
      this.prestigeShopDiscount = prestigeSystem.getTalentBonus('shopDiscount') / 100
      this.prestigeItemRarityBonus = prestigeSystem.getTalentBonus('itemRarityPercent') / 100
      this.prestigeCDRBonus = prestigeSystem.getTalentBonus('cdrPercent') / 100
      this.prestigeHasExtraLife = prestigeSystem.getTalentBonus('hasExtraLife') > 0
      this.prestigeExtraLifeUsed = false
      this.lastPrestigeRegenTick = 0

      // Apply HP bonus
      if (this.prestigeHPBonus > 0) {
        this.maxHealth = Math.floor(this.maxHealth * (1 + this.prestigeHPBonus))
        this.health = this.maxHealth
      }

      // Apply starting money
      if (this.prestigeStartingMoney > 0) {
        this.money += this.prestigeStartingMoney
      }
    } catch (e) {
      console.warn('Failed to load prestige bonuses:', e)
    }
  }

  // COMPANION SYSTEM: Load companion bonuses
  loadCompanionBonuses() {
    try {
      const bonuses = companionSystem.getPassiveBonuses()
      this.companionSpeedBonus = bonuses.speedPercent / 100
    } catch (e) {
      console.warn('Failed to load companion bonuses:', e)
    }
  }

  // CRAFTING SYSTEM: Load crafting bonuses for current weapon
  loadCraftingBonuses() {
    try {
      const weaponName = this.weapons[this.currentWeapon].name
      const bonuses = craftingSystem.getAggregatedCraftBonuses(weaponName)
      this.craftingDamageBonus = (bonuses.damagePercent ?? 0) / 100
      this.craftingFireRateBonus = (bonuses.fireRatePercent ?? 0) / 100
      this.craftingAmmoBonus = bonuses.ammoFlat ?? 0
      this.craftingCritBonus = (bonuses.critPercent ?? 0) / 100
      this.craftingSpeedBonus = (bonuses.speedPercent ?? 0) / 100
      this.craftingLifestealBonus = (bonuses.lifestealPercent ?? 0) / 100

      // Apply ammo bonus
      if (this.craftingAmmoBonus > 0) {
        this.weapons[this.currentWeapon].maxAmmo = this.BASE_WEAPONS[this.currentWeapon].maxAmmo + Math.floor(this.craftingAmmoBonus)
        this.maxAmmo = this.weapons[this.currentWeapon].maxAmmo
      }
    } catch (e) {
      console.warn('Failed to load crafting bonuses:', e)
    }
  }

  // BLESSING SYSTEM: Load active blessing bonuses from EventSystem
  loadBlessingBonuses() {
    try {
      this.blessingDamageBonus = 0
      this.blessingSpeedBonus = 0
      this.blessingFireRateBonus = 0
      this.blessingGoldBonus = 0
      this.blessingHPBonus = 0
      this.blessingCritBonus = 0
      this.blessingLifestealBonus = 0

      const blessings = eventSystem.getActiveBlessings()
      for (const b of blessings) {
        const stat = b.blessing.stat
        const val = b.blessing.value
        if (stat === 'damagePercent') this.blessingDamageBonus += val / 100
        else if (stat === 'maxHP') this.blessingHPBonus += val
        else if (stat === 'goldPercent') this.blessingGoldBonus += val / 100
        else if (stat === 'speedFireRatePercent') {
          this.blessingSpeedBonus += val / 100
          this.blessingFireRateBonus += val / 100
        }
        else if (stat === 'lifestealPercent') this.blessingLifestealBonus += val / 100
        else if (stat === 'critPercent') this.blessingCritBonus += val / 100
      }

      // Also apply curse buff/curse stat effects
      const curses = eventSystem.getActiveCurses()
      for (const c of curses) {
        // Apply the buff part
        const bStat = c.curse.buffStat
        const bVal = c.curse.buffValue
        if (bStat === 'damagePercent') this.blessingDamageBonus += bVal / 100
        else if (bStat === 'fireRatePercent') this.blessingFireRateBonus += bVal / 100
        else if (bStat === 'speedPercent') this.blessingSpeedBonus += bVal / 100
        else if (bStat === 'allPercent') {
          this.blessingDamageBonus += bVal / 100
          this.blessingSpeedBonus += bVal / 100
          this.blessingFireRateBonus += bVal / 100
        }

        // Apply the curse part
        const cStat = c.curse.curseStat
        const cVal = c.curse.curseValue
        if (cStat === 'maxHPPercent') {
          const hpChange = Math.floor(this.maxHealth * (cVal / 100))
          this.blessingHPBonus += hpChange  // cVal is negative
        }
        else if (cStat === 'damagePercent') this.blessingDamageBonus += cVal / 100
        // dotDPS curses are handled in GameSceneV3 update loop, not here
      }

      // Apply HP bonus from blessings
      if (this.blessingHPBonus !== 0) {
        this.maxHealth += this.blessingHPBonus
        if (this.maxHealth < 1) this.maxHealth = 1
        this.health = Math.min(this.health, this.maxHealth)
      }
    } catch (e) {
      console.warn('Failed to load blessing bonuses:', e)
    }
  }

  // PRESTIGE: Extra life check — returns true if revived
  checkPrestigeExtraLife(): boolean {
    if (this.prestigeHasExtraLife && !this.prestigeExtraLifeUsed && this.health <= 0) {
      this.prestigeExtraLifeUsed = true
      this.health = Math.floor(this.maxHealth * 0.5)
      this.emitMessage('SECOND WIND! Revived at 50% HP!', 'success')
      return true
    }
    return false
  }

  // PRESTIGE: Regen tick (call from update loop)
  updatePrestigeRegen() {
    if (this.prestigeRegenPerSec <= 0) return
    const now = this.scene.time.now
    if (now - this.lastPrestigeRegenTick >= 1000) {
      this.lastPrestigeRegenTick = now
      this.heal(this.prestigeRegenPerSec)
    }
  }

  // ELEMENTAL: Get bullet tint for current weapon
  getElementalBulletTint(): number | null {
    return elementalSystem.getBulletTint(this.weapons[this.currentWeapon].name)
  }

  // ELEMENTAL: Get element config for current weapon
  getCurrentWeaponElement() {
    return elementalSystem.getDamageModifier(this.weapons[this.currentWeapon].name)
  }

  // CROSS-GAME SYNERGY: Load bonus from Dot Clicker using unified synergy service
  loadClickerSynergy() {
    try {
      const bonuses = crossGameSynergy.calculateBonuses()

      // Apply damage bonus (capped at 100%)
      this.clickerSynergyBonus = bonuses.slayerDamageBonus

      // Apply health bonus
      if (bonuses.slayerHealthBonus > 0) {
        this.maxHealth += bonuses.slayerHealthBonus
        this.health = this.maxHealth
      }

      // Apply starting money
      if (bonuses.slayerStartingMoney > 0) {
        this.money += bonuses.slayerStartingMoney
      }

      // Store XP bonus for later use
      this.shopXPBonus += bonuses.slayerXPBonus
    } catch (e) {
      console.warn('Failed to load cross-game synergy:', e)
    }
  }

  // SHOP SYSTEM INTEGRATION
  applyShopBonuses(shopManager: ShopManager) {
    this.shopManager = shopManager

    // Cache bonuses for performance
    this.shopDamageBonus = shopManager.getBonus('damage')
    this.shopFireRateBonus = shopManager.getBonus('fireRate')
    this.shopAmmoBonus = shopManager.getBonus('ammo')
    this.shopHealthBonus = shopManager.getBonus('health')
    this.shopSpeedBonus = shopManager.getBonus('speed')
    this.shopCritBonus = shopManager.getBonus('critChance')
    this.shopMoneyBonus = shopManager.getBonus('moneyBoost')
    this.shopXPBonus = shopManager.getBonus('xpBoost')

    // Abilities (Keys 1-3)
    this.hasDash = shopManager.hasAbility('dash')
    this.hasShield = shopManager.hasAbility('shield')
    this.hasTimeSlow = shopManager.hasAbility('timeSlow')

    // ROGUELIKE: Advanced Abilities (Keys 4-9)
    this.hasExplosiveRounds = shopManager.hasAbility('explosiveRounds')
    this.hasBerserk = shopManager.hasAbility('berserk')
    this.hasTeleport = shopManager.hasAbility('teleport')
    this.hasLifeDrain = shopManager.hasAbility('lifeDrain')
    this.hasBulletTime = shopManager.hasAbility('bulletTime')
    this.hasOrbitalStrike = shopManager.hasAbility('orbitalStrike')

    // Update stats
    this.applySkillBonuses()

    // Update weapon max ammo (use base values to prevent stacking bug)
    this.weapons.forEach((weapon, index) => {
      weapon.maxAmmo = this.BASE_WEAPONS[index].maxAmmo + this.shopAmmoBonus
    })
  }

  private recalculateSpeed() {
    const skillSpeedBonus = this.skillTree.getTotalBonus('speed')
    // Cap the bonus multiplier to prevent extreme speeds (max 100% bonus from skills/shop)
    const totalBonus = Math.min(skillSpeedBonus + this.shopSpeedBonus, 1.0)

    // Base speed is 200, modified by skills and shop (NOT class - that's applied separately)
    this.baseSpeed = 200 * (1 + totalBonus)

    // Enforce max base speed
    this.baseSpeed = Math.min(this.baseSpeed, 400)

    // Calculate final speed
    this.speed = this.baseSpeed

    // Apply floor modifier speed
    if (this.modifierEffects.playerSpeedMult) {
      this.speed *= this.modifierEffects.playerSpeedMult
    }

    // Apply companion speed bonus
    if (this.companionSpeedBonus > 0) {
      this.speed *= (1 + this.companionSpeedBonus)
    }

    // Apply crafting speed bonus
    if (this.craftingSpeedBonus > 0) {
      this.speed *= (1 + this.craftingSpeedBonus)
    }

    // Apply blessing speed bonus
    if (this.blessingSpeedBonus !== 0) {
      this.speed *= (1 + this.blessingSpeedBonus)
    }

    // Apply speed boost power-up (capped at 1.3x to prevent crazy speeds)
    if (this.speedBoostActive) {
      this.speed *= 1.3
    }

    // Enforce absolute max speed
    this.speed = Math.min(this.speed, this.MAX_SPEED)
  }

  getCurrentDamage(): number {
    let damage = this.weapons[this.currentWeapon].damage

    // Apply skill bonus
    const skillDamageBonus = this.skillTree.getTotalBonus('damage')
    damage *= (1 + skillDamageBonus + this.shopDamageBonus)

    // Apply class damage bonus
    damage *= (1 + this.classDamageBonus)

    // Apply cross-game synergy bonus from Dot Clicker
    damage *= (1 + this.clickerSynergyBonus)

    // Apply floor modifier damage bonus
    if (this.modifierEffects.playerDamageMult) {
      damage *= this.modifierEffects.playerDamageMult
    }

    // Apply weapon mastery bonus
    try {
      const masteryBonus = weaponMastery.getBonus(this.weapons[this.currentWeapon].name)
      damage *= masteryBonus.damageMult
    } catch (e) { /* ignore */ }

    // Apply item set bonuses
    if (this.activeSetEffects.damageMult) {
      damage *= this.activeSetEffects.damageMult
    }

    // Apply prestige damage bonus
    if (this.prestigeDamageBonus > 0) {
      damage *= (1 + this.prestigeDamageBonus)
    }

    // Apply crafting bonus
    if (this.craftingDamageBonus !== 0) {
      damage *= (1 + this.craftingDamageBonus)
    }

    // Apply blessing bonus
    if (this.blessingDamageBonus !== 0) {
      damage *= (1 + this.blessingDamageBonus)
    }

    // Apply elemental base damage multiplier
    const elementConfig = this.getCurrentWeaponElement()
    if (elementConfig) {
      damage *= elementConfig.baseDamageMult
    }

    // Apply companion boss damage bonus (applied in GameSceneV3 for boss-specific check)

    // Apply power-up bonus
    if (this.damageBoostActive) {
      damage *= 2
    }

    // BERSERKER CLASS: +50% damage when below 50% HP
    if (this.playerClass?.id === 'berserker' && this.health < this.maxHealth * 0.5) {
      damage *= 1.5
    }

    // Berserker set: +1% damage per missing HP%
    if (this.activeSetEffects.dmgPerMissingHPPct) {
      const missingHPPct = 1 - (this.health / this.maxHealth)
      damage *= (1 + missingHPPct * this.activeSetEffects.dmgPerMissingHPPct)
    }

    // Critical hit chance (skill + shop + prestige + crafting + blessing)
    const skillCritChance = this.skillTree.getTotalBonus('critChance')
    const totalCritChance = skillCritChance + this.shopCritBonus + this.prestigeCritBonus + this.craftingCritBonus + this.blessingCritBonus
    if (Math.random() < totalCritChance) {
      damage *= 3 // Critical hit!
      this.emitCriticalHit()
    }

    return Math.floor(damage)
  }

  getModifiedFireRate(): number {
    let fireRate = this.weapons[this.currentWeapon].fireRate

    // Apply skill bonus (cap total bonus at 60% reduction to prevent too fast)
    const skillFireRateBonus = this.skillTree.getTotalBonus('fireRate')
    const totalBonus = Math.min(skillFireRateBonus + this.shopFireRateBonus + this.classFireRateBonus, 0.6)
    fireRate *= (1 - totalBonus)

    // Apply rapid fire power-up (0.7x fire rate = 30% faster, not 50%)
    if (this.rapidFireActive) {
      fireRate *= 0.7
    }

    // Time slow ability (0.8x fire rate = 20% faster)
    if (this.timeSlowActive) {
      fireRate *= 0.8
    }

    // Apply floor modifier fire rate (higher mult = faster fire = lower interval)
    if (this.modifierEffects.playerFireRateMult) {
      fireRate /= this.modifierEffects.playerFireRateMult
    }

    // Apply weapon mastery fire rate bonus
    try {
      const masteryBonus = weaponMastery.getBonus(this.weapons[this.currentWeapon].name)
      fireRate /= masteryBonus.fireRateMult
    } catch (e) { /* ignore */ }

    // Apply crafting fire rate bonus
    if (this.craftingFireRateBonus > 0) {
      fireRate /= (1 + this.craftingFireRateBonus)
    }

    // Apply blessing fire rate bonus
    if (this.blessingFireRateBonus > 0) {
      fireRate /= (1 + this.blessingFireRateBonus)
    }

    // Apply item set fire rate bonus
    if (this.activeSetEffects.fireRateMult) {
      fireRate /= this.activeSetEffects.fireRateMult
    }

    // IMPORTANT: Cap minimum fire rate at 50ms to prevent insane shooting
    const MIN_FIRE_RATE = 50
    return Math.max(fireRate, MIN_FIRE_RATE)
  }

  // VAMPIRE CLASS: Heal on kill
  onKillEnemy(): void {
    if (this.playerClass?.id === 'vampire') {
      const healAmount = Math.floor(this.maxHealth * 0.03) // 3% of max HP
      this.health = Math.min(this.health + healAmount, this.maxHealth)
    }
  }

  applyLuckBonus(amount: number): number {
    const skillLuckBonus = this.skillTree.getTotalBonus('luck')
    return Math.floor(amount * (1 + skillLuckBonus))
  }

  private emitCriticalHit() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gameEvent', {
        detail: {
          type: 'message',
          data: { text: '💥 CRITICAL HIT! 💥', type: 'warning' }
        }
      }))
    }
  }

  // Override existing methods to use new damage system
  getCurrentWeaponDamage(): number {
    return this.getCurrentDamage()
  }

  // Override shoot method for multi-shot
  shoot(targetX: number, targetY: number) {
    const currentTime = this.scene.time.now
    const weapon = this.weapons[this.currentWeapon]
    const modifiedFireRate = this.getModifiedFireRate()

    // Check fire rate
    if (currentTime - this.lastShot < modifiedFireRate) {
      return
    }

    // Empty magazine: reload automatically after a short delay instead of
    // silently doing nothing (new players didn't know about R). R and the
    // shop's Auto Reload upgrade are still instant.
    if (this.currentAmmo <= 0) {
      this.startAutoReload()
      return
    }

    this.lastShot = currentTime
    this.currentAmmo--

    // Calculate direction
    const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY)
    const damage = this.getCurrentDamage()

    // Emit shot event for visual effects (muzzle flash)
    this.scene.events.emit('playerShot', { x: this.x, y: this.y, angle })

    // Multi-shot power-up
    if (this.multiShotActive) {
      // Fire 3 shots in a spread
      for (let i = -1; i <= 1; i++) {
        const spreadAngle = angle + (i * 0.2)
        this.weaponSystem.fireBullet(this.x, this.y, spreadAngle, damage)
      }
    }
    // Shotgun fires multiple pellets
    else if (weapon.name === 'Shotgun') {
      for (let i = 0; i < 5; i++) {
        const spread = (Math.random() - 0.5) * 0.3
        this.weaponSystem.fireBullet(this.x, this.y, angle + spread, damage)
      }
    }
    // Rocket launcher - fires explosive projectile (handled in GameScene for AOE)
    else if (weapon.name === 'Rocket') {
      this.weaponSystem.fireBullet(this.x, this.y, angle, damage)
      // Screen shake for rocket
      this.scene.cameras.main.shake(100, 0.003)
    }
    // Minigun - slight spread for rapid fire
    else if (weapon.name === 'Minigun') {
      const spread = (Math.random() - 0.5) * 0.15
      this.weaponSystem.fireBullet(this.x, this.y, angle + spread, damage)
    }
    // Plasma cannon - fires 2 parallel shots
    else if (weapon.name === 'Plasma') {
      const perpAngle = angle + Math.PI / 2
      const offset = 8
      this.weaponSystem.fireBullet(
        this.x + Math.cos(perpAngle) * offset,
        this.y + Math.sin(perpAngle) * offset,
        angle, damage
      )
      this.weaponSystem.fireBullet(
        this.x - Math.cos(perpAngle) * offset,
        this.y - Math.sin(perpAngle) * offset,
        angle, damage
      )
    }
    // Laser - accurate beam (normal shot but guaranteed hit feel)
    else if (weapon.name === 'Laser') {
      this.weaponSystem.fireBullet(this.x, this.y, angle, damage)
    }
    // Normal shot
    else {
      this.weaponSystem.fireBullet(this.x, this.y, angle, damage)
    }

    // Visual feedback removed (too flashy)
  }

  // Override takeDamage for invincibility and shield
  takeDamage(amount: number) {
    if (this.invincibilityActive) return

    // Shield blocks damage
    if (this.shieldHits > 0) {
      this.shieldHits--
      if (this.shieldHits === 0) {
        this.emitMessage('🛡️ Shield depleted!', 'warning')
      }
      return
    }

    this.health -= amount
    if (this.health < 0) this.health = 0

    // Visual feedback
    this.setTint(0xff0000)
    this.scene.time.delayedCall(100, () => {
      if (this.damageBoostActive) {
        this.setTint(0xff6b6b)
      } else {
        this.clearTint()
      }
    })

    this.scene.cameras.main.shake(50, 0.002)
  }

  // ABILITY METHODS
  canDash(): boolean {
    return this.hasDash && this.scene.time.now >= this.dashCooldown
  }

  performDash() {
    if (!this.canDash()) return

    this.dashCooldown = this.scene.time.now + 2000 // FAST: 2 second cooldown

    // Get cursor direction
    const pointer = this.scene.input.activePointer
    const target = this.aimTarget || { x: pointer.worldX, y: pointer.worldY }
    const angle = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y)

    // Dash in that direction
    const dashDistance = 300
    const dashX = this.x + Math.cos(angle) * dashDistance
    const dashY = this.y + Math.sin(angle) * dashDistance

    // Tween for smooth dash
    this.scene.tweens.add({
      targets: this,
      x: dashX,
      y: dashY,
      duration: 150,
      ease: 'Cubic.easeOut',
    })

    // Invincibility during dash
    this.activateInvincibility(200)

    this.emitMessage('💨 DASH!', 'success')
  }

  canActivateShield(): boolean {
    return this.hasShield && this.shieldHits === 0 && this.scene.time.now >= this.shieldCooldown
  }

  activateShield() {
    if (!this.canActivateShield()) return

    this.shieldHits = 5
    this.shieldCooldown = this.scene.time.now + 10000 // FAST: 10 second cooldown

    // Visual feedback
    this.setTint(0x00ffff)
    this.scene.time.delayedCall(200, () => this.clearTint())

    this.emitMessage('🛡️ Shield activated! (5 hits)', 'success')
  }

  canActivateTimeSlow(): boolean {
    return this.hasTimeSlow && !this.timeSlowActive && this.scene.time.now >= this.timeSlowCooldown
  }

  activateTimeSlow() {
    if (!this.canActivateTimeSlow()) return

    this.timeSlowActive = true
    this.timeSlowEnd = this.scene.time.now + 5000 // 5 seconds
    this.timeSlowCooldown = this.scene.time.now + 12000 // FAST: 12 second cooldown

    // Slow down enemies (handled in GameScene)
    this.scene.time.timeScale = 0.5

    this.emitMessage('⏱️ TIME SLOW ACTIVATED!', 'warning')
  }

  // NEW ABILITIES (Keys 4-9)
  canActivateExplosiveRounds(): boolean {
    return this.hasExplosiveRounds && !this.explosiveRoundsActive && this.scene.time.now >= this.explosiveRoundsCooldown
  }

  activateExplosiveRounds() {
    if (!this.canActivateExplosiveRounds()) return
    this.explosiveRoundsActive = true
    this.explosiveRoundsShots = 10 // Next 10 shots explode
    this.explosiveRoundsCooldown = this.scene.time.now + 8000 // FAST: 8 second cooldown
    this.setTint(0xff6600)
    this.scene.time.delayedCall(200, () => this.clearTint())
  }

  canActivateBerserk(): boolean {
    return this.hasBerserk && !this.berserkActive && this.scene.time.now >= this.berserkCooldown
  }

  activateBerserk() {
    if (!this.canActivateBerserk()) return
    this.berserkActive = true
    this.berserkEnd = this.scene.time.now + 8000 // 8 seconds
    this.berserkCooldown = this.scene.time.now + 10000 // FAST: 10 second cooldown
    this.setTint(0xff0000)
  }

  canActivateTeleport(): boolean {
    return this.hasTeleport && this.scene.time.now >= this.teleportCooldown
  }

  activateTeleport(targetX: number, targetY: number) {
    if (!this.canActivateTeleport()) return
    // Teleport particle effect
    const startX = this.x
    const startY = this.y

    // Instant teleport
    this.setPosition(targetX, targetY)
    this.teleportCooldown = this.scene.time.now + 6000 // FAST: 6 second cooldown

    // Flash effect removed (too flashy)
  }

  canActivateLifeDrain(): boolean {
    return this.hasLifeDrain && !this.lifeDrainActive && this.scene.time.now >= this.lifeDrainCooldown
  }

  activateLifeDrain() {
    if (!this.canActivateLifeDrain()) return
    this.lifeDrainActive = true
    this.lifeDrainEnd = this.scene.time.now + 10000 // 10 seconds
    this.lifeDrainCooldown = this.scene.time.now + 12000 // FAST: 12 second cooldown
    this.setTint(0x9900ff)
  }

  canActivateBulletTime(): boolean {
    return this.hasBulletTime && !this.bulletTimeActive && this.scene.time.now >= this.bulletTimeCooldown
  }

  activateBulletTime() {
    if (!this.canActivateBulletTime()) return
    this.bulletTimeActive = true
    this.bulletTimeEnd = this.scene.time.now + 4000 // 4 seconds
    this.bulletTimeCooldown = this.scene.time.now + 15000 // FAST: 15 second cooldown
    this.scene.time.timeScale = 0.3 // Even slower than time slow
    this.setTint(0x00ffff)
  }

  canActivateOrbitalStrike(): boolean {
    return this.hasOrbitalStrike && this.scene.time.now >= this.orbitalStrikeCooldown
  }

  activateOrbitalStrike(targetX: number, targetY: number) {
    if (!this.canActivateOrbitalStrike()) return
    this.orbitalStrikeCooldown = this.scene.time.now + 20000 // FAST: 20 second cooldown
    // Emit event for GameScene to handle the strike
    this.scene.events.emit('orbitalStrike', { x: targetX, y: targetY })
    this.scene.cameras.main.shake(150, 0.003)
  }

  // Getters for ability states
  isExplosiveRoundsActive(): boolean { return this.explosiveRoundsActive }
  isBerserkActive(): boolean { return this.berserkActive }
  isLifeDrainActive(): boolean { return this.lifeDrainActive }
  isBulletTimeActive(): boolean { return this.bulletTimeActive }

  // TESTING: Auto-click/reload checkers
  hasAutoClick(): boolean {
    return this.shopManager ? this.shopManager.hasAbility('autoClick') : false
  }

  hasAutoReload(): boolean {
    return this.shopManager ? this.shopManager.hasAbility('autoReload') : false
  }

  updateAbilities() {
    // Check time slow expiration
    if (this.timeSlowActive && this.scene.time.now >= this.timeSlowEnd) {
      this.timeSlowActive = false
      this.scene.time.timeScale = 1.0
    }

    // Check berserk expiration
    if (this.berserkActive && this.scene.time.now >= this.berserkEnd) {
      this.berserkActive = false
      this.clearTint()
    }

    // Check life drain expiration
    if (this.lifeDrainActive && this.scene.time.now >= this.lifeDrainEnd) {
      this.lifeDrainActive = false
      this.clearTint()
    }

    // Check bullet time expiration
    if (this.bulletTimeActive && this.scene.time.now >= this.bulletTimeEnd) {
      this.bulletTimeActive = false
      this.scene.time.timeScale = 1.0
      this.clearTint()
    }

    // Reset explosive rounds when shots run out
    if (this.explosiveRoundsActive && this.explosiveRoundsShots <= 0) {
      this.explosiveRoundsActive = false
      this.clearTint()
    }
  }

  isTimeSlowActive(): boolean {
    return this.timeSlowActive
  }

  getShieldHits(): number {
    return this.shieldHits
  }

  private emitMessage(text: string, type: 'success' | 'warning' | 'danger') {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('gameEvent', {
        detail: {
          type: 'message',
          data: { text, type }
        }
      }))
    }
  }

  // CREATIVE EXPANSION: XP requirement calculator for level scaling
  private getXPForLevel(level: number): number {
    // Exponential scaling: level 1 needs 100 XP, level 50 needs ~12,500 XP, level 100 needs ~50,000 XP
    return Math.floor(100 * Math.pow(level, 1.3))
  }

  private getTotalXPForLevel(targetLevel: number): number {
    let total = 0
    for (let i = 1; i < targetLevel; i++) {
      total += this.getXPForLevel(i)
    }
    return total
  }

  // Override addXP for skill points
  addXP(amount: number) {
    // Apply luck bonus
    amount = this.applyLuckBonus(amount)

    // Apply shop XP bonus
    amount = Math.floor(amount * (1 + this.shopXPBonus))

    // Apply XP boost power-up
    if (this.xpBoostActive) {
      amount *= 2
    }

    this.xp += amount

    // CREATIVE EXPANSION: Level scaling up to level 100!
    const MAX_LEVEL = 100

    while (this.level < MAX_LEVEL) {
      const xpNeeded = this.getTotalXPForLevel(this.level + 1)
      if (this.xp >= xpNeeded) {
        this.level++
        this.skillPoints++ // Gain 1 skill point per level

        // CREATIVE EXPANSION: Milestone rewards!
        let bonusMessage = ''
        if (this.level === 10) {
          this.money += 5000
          bonusMessage = ' +$5000 BONUS!'
        } else if (this.level === 25) {
          this.money += 15000
          bonusMessage = ' +$15000 BONUS!'
        } else if (this.level === 50) {
          this.money += 50000
          this.skillPoints += 5
          bonusMessage = ' +$50000 + 5 SKILL POINTS!'
        } else if (this.level === 75) {
          this.money += 100000
          this.skillPoints += 10
          bonusMessage = ' +$100000 + 10 SKILL POINTS!'
        } else if (this.level === 100) {
          this.money += 500000
          this.skillPoints += 25
          bonusMessage = ' 🎉 MAX LEVEL! +$500000 + 25 SKILL POINTS!'
        }

        this.applySkillBonuses()
        this.health = this.maxHealth

        // Message
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('gameEvent', {
            detail: {
              type: 'message',
              data: { text: `Level Up! Now level ${this.level} (+1 Skill Point)${bonusMessage}`, type: 'success' }
            }
          }))
        }
      } else {
        break
      }
    }
  }

  // Override addMoney for luck bonus
  addMoney(amount: number) {
    if (amount > 0) {
      amount = this.applyLuckBonus(amount)
      // Apply shop money bonus
      amount = Math.floor(amount * (1 + this.shopMoneyBonus))
      // Apply gold rush power-up
      if (this.goldRushActive) {
        amount *= 2
      }
    }
    this.money += amount
  }

  // ═══════════════════════════════════════════════════════════════
  // ARTIFACT TRIGGER ENGINE
  // ═══════════════════════════════════════════════════════════════

  equipArtifact(artifact: ArtifactDefinition) {
    // If we already have one equipped, move it to inventory
    if (this.equippedArtifact) {
      this.artifactInventory.push(this.equippedArtifact)
    }
    // Remove from inventory if it was there
    this.artifactInventory = this.artifactInventory.filter(a => a.id !== artifact.id)
    this.equippedArtifact = artifact
    this.artifactShotCounter = 0
    this.artifactKillCounter = 0
    this.artifactKillTimes = []
    this.artifactTimerLast = 0
    this.artifactReviveUsed = false
    this.emitMessage(`Equipped: ${artifact.icon} ${artifact.name}`, 'success')
    this.saveArtifacts()
  }

  unequipArtifact() {
    if (this.equippedArtifact) {
      this.artifactInventory.push(this.equippedArtifact)
      this.equippedArtifact = null
      this.saveArtifacts()
    }
  }

  addArtifactToInventory(artifact: ArtifactDefinition) {
    // Don't add duplicates
    const hasDuplicate = this.artifactInventory.some(a => a.id === artifact.id) ||
                         (this.equippedArtifact?.id === artifact.id)
    if (hasDuplicate) return false
    this.artifactInventory.push(artifact)
    this.saveArtifacts()
    return true
  }

  private saveArtifacts() {
    try {
      const data = {
        equipped: this.equippedArtifact?.id || null,
        inventory: this.artifactInventory.map(a => a.id)
      }
      localStorage.setItem('dotslayer_artifacts', JSON.stringify(data))
    } catch (e) { /* ignore */ }
  }

  /** Called every time player fires a shot */
  onShotFired(): ArtifactEffect | null {
    if (!this.equippedArtifact) return null
    this.artifactShotCounter++
    const trigger = this.equippedArtifact.trigger
    if (trigger.type === 'on_nth_shot' && this.artifactShotCounter >= trigger.n) {
      this.artifactShotCounter = 0
      return this.equippedArtifact.effect
    }
    return null
  }

  /** Called when player kills an enemy */
  onEnemyKilledArtifact(): ArtifactEffect | null {
    if (!this.equippedArtifact) return null
    const now = Date.now()
    const trigger = this.equippedArtifact.trigger

    this.artifactKillCounter++
    this.artifactKillTimes.push(now)

    // on_kill trigger
    if (trigger.type === 'on_kill') {
      if (Math.random() < trigger.chance) {
        return this.equippedArtifact.effect
      }
    }

    // on_kill_count trigger
    if (trigger.type === 'on_kill_count' && this.artifactKillCounter >= trigger.every) {
      this.artifactKillCounter = 0
      return this.equippedArtifact.effect
    }

    // on_kill_streak trigger
    if (trigger.type === 'on_kill_streak') {
      // Filter kills within the time window
      this.artifactKillTimes = this.artifactKillTimes.filter(t => now - t < trigger.window)
      if (this.artifactKillTimes.length >= trigger.kills) {
        this.artifactKillTimes = []
        return this.equippedArtifact.effect
      }
    }

    return null
  }

  /** Called when player takes damage */
  onDamageTakenArtifact(attackerX?: number, attackerY?: number): ArtifactEffect | null {
    if (!this.equippedArtifact) return null
    const trigger = this.equippedArtifact.trigger

    if (trigger.type === 'on_hit_received') {
      if (Math.random() < trigger.chance) {
        return this.equippedArtifact.effect
      }
    }

    return null
  }

  /** Called when player dies - check for revive artifact */
  onPlayerDeathArtifact(): ArtifactEffect | null {
    if (!this.equippedArtifact || this.artifactReviveUsed) return null
    if (this.equippedArtifact.trigger.type === 'on_death') {
      this.artifactReviveUsed = true
      return this.equippedArtifact.effect
    }
    return null
  }

  /** Called on reload */
  onReloadArtifact(): ArtifactEffect | null {
    if (!this.equippedArtifact) return null
    const trigger = this.equippedArtifact.trigger
    if (trigger.type === 'on_reload' && Math.random() < trigger.chance) {
      return this.equippedArtifact.effect
    }
    return null
  }

  /** Check passive artifact effects (called in update loop) */
  checkPassiveArtifact(): ArtifactEffect | null {
    if (!this.equippedArtifact) return null
    const trigger = this.equippedArtifact.trigger

    // Passive (always active)
    if (trigger.type === 'passive') {
      return this.equippedArtifact.effect
    }

    // Timer-based
    if (trigger.type === 'on_timer') {
      const now = Date.now()
      if (now - this.artifactTimerLast >= trigger.interval) {
        this.artifactTimerLast = now
        return this.equippedArtifact.effect
      }
    }

    // Low health threshold
    if (trigger.type === 'on_low_health') {
      if (this.health > 0 && this.health / this.maxHealth <= trigger.threshold) {
        return this.equippedArtifact.effect
      }
    }

    return null
  }

  destroy(fromScene?: boolean) {
    this.aimLine.destroy()
    this.powerUpIndicators.destroy()
    super.destroy(fromScene)
  }
}
