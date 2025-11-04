// Game Configuration
const CONFIG = {
    MAP_WIDTH: 5000,
    MAP_HEIGHT: 5000,
    PLAYER_SPEED: 5,
    PLAYER_SIZE: 20,
    PLAYER_MAX_HEALTH: 100,
    ASTEROID_MIN_SIZE: 20,
    ASTEROID_MAX_SIZE: 60,
    ASTEROID_COUNT: 80,
    ASTEROID_SPEED_RANGE: [0.5, 2],
    PROJECTILE_SPEED: 10,
    MISSILE_SPEED: 6,
    MISSILE_TURN_SPEED: 0.05,
};

// Weapon Types
const WEAPONS = [
    {
        name: 'Laser',
        fireRate: 200,
        projectileSpeed: 12,
        damage: 10,
        color: '#00ff00',
        spread: 0,
        projectileCount: 1
    },
    {
        name: 'Spread',
        fireRate: 300,
        projectileSpeed: 10,
        damage: 7,
        color: '#ffff00',
        spread: 0.3,
        projectileCount: 5
    },
    {
        name: 'Missile',
        fireRate: 500,
        projectileSpeed: 6,
        damage: 30,
        color: '#ff0000',
        spread: 0,
        projectileCount: 1,
        homing: true
    }
];

// Game State
class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();
        
        this.player = null;
        this.asteroids = [];
        this.projectiles = [];
        this.particles = [];
        
        this.camera = { x: 0, y: 0 };
        this.keys = {};
        this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0 };
        this.mouseDown = false;
        
        this.score = 0;
        this.currentWeapon = 0;
        this.lastFireTime = 0;
        this.gameOver = false;
        
        this.setupEventListeners();
        this.init();
        this.gameLoop();
    }
    
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }
    
    init() {
        // Create player in center of map
        this.player = new Player(CONFIG.MAP_WIDTH / 2, CONFIG.MAP_HEIGHT / 2);
        
        // Generate asteroids
        this.asteroids = [];
        for (let i = 0; i < CONFIG.ASTEROID_COUNT; i++) {
            let x, y;
            do {
                x = Math.random() * CONFIG.MAP_WIDTH;
                y = Math.random() * CONFIG.MAP_HEIGHT;
            } while (this.distanceBetween(x, y, this.player.x, this.player.y) < 300);
            
            this.asteroids.push(new Asteroid(x, y));
        }
        
        this.updateCamera();
        this.updateUI();
    }
    
    setupEventListeners() {
        window.addEventListener('resize', () => this.resizeCanvas());
        
        window.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
            
            // Weapon switching
            if (e.key === '1') this.switchWeapon(0);
            if (e.key === '2') this.switchWeapon(1);
            if (e.key === '3') this.switchWeapon(2);
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - rect.left;
            this.mouse.y = e.clientY - rect.top;
            this.mouse.worldX = this.mouse.x + this.camera.x;
            this.mouse.worldY = this.mouse.y + this.camera.y;
        });
        
        this.canvas.addEventListener('mousedown', () => {
            this.mouseDown = true;
        });
        
        this.canvas.addEventListener('mouseup', () => {
            this.mouseDown = false;
        });
        
        // Weapon button clicks
        document.querySelectorAll('.weapon-button').forEach((btn, index) => {
            btn.addEventListener('click', () => this.switchWeapon(index));
        });
        
        // Restart button
        document.getElementById('restart-button').addEventListener('click', () => {
            this.restart();
        });
    }
    
    switchWeapon(weaponIndex) {
        if (weaponIndex >= 0 && weaponIndex < WEAPONS.length) {
            this.currentWeapon = weaponIndex;
            this.updateUI();
            
            // Update weapon button UI
            document.querySelectorAll('.weapon-button').forEach((btn, index) => {
                btn.classList.toggle('active', index === weaponIndex);
            });
        }
    }
    
    fire() {
        const now = Date.now();
        const weapon = WEAPONS[this.currentWeapon];
        
        if (now - this.lastFireTime < weapon.fireRate) return;
        
        this.lastFireTime = now;
        
        const angle = Math.atan2(
            this.mouse.worldY - this.player.y,
            this.mouse.worldX - this.player.x
        );
        
        for (let i = 0; i < weapon.projectileCount; i++) {
            let projectileAngle = angle;
            
            if (weapon.spread > 0) {
                const spreadOffset = (i - (weapon.projectileCount - 1) / 2) * weapon.spread;
                projectileAngle += spreadOffset;
            }
            
            const projectile = new Projectile(
                this.player.x,
                this.player.y,
                projectileAngle,
                weapon,
                weapon.homing
            );
            
            this.projectiles.push(projectile);
        }
    }
    
    update() {
        if (this.gameOver) return;
        
        // Player movement
        let dx = 0;
        let dy = 0;
        
        if (this.keys['w'] || this.keys['arrowup']) dy -= 1;
        if (this.keys['s'] || this.keys['arrowdown']) dy += 1;
        if (this.keys['a'] || this.keys['arrowleft']) dx -= 1;
        if (this.keys['d'] || this.keys['arrowright']) dx += 1;
        
        // Normalize diagonal movement
        const DIAGONAL_FACTOR = Math.SQRT1_2; // 1/sqrt(2) ≈ 0.707
        if (dx !== 0 && dy !== 0) {
            dx *= DIAGONAL_FACTOR;
            dy *= DIAGONAL_FACTOR;
        }
        
        this.player.move(dx * CONFIG.PLAYER_SPEED, dy * CONFIG.PLAYER_SPEED);
        
        // Shooting
        if (this.mouseDown) {
            this.fire();
        }
        
        // Update projectiles
        this.projectiles = this.projectiles.filter(p => {
            p.update(this.asteroids);
            return p.alive && this.isInMapBounds(p.x, p.y);
        });
        
        // Update asteroids
        this.asteroids.forEach(asteroid => {
            asteroid.update();
            asteroid.wrapAround();
        });
        
        // Update particles
        this.particles = this.particles.filter(p => {
            p.update();
            return p.life > 0;
        });
        
        // Check collisions
        this.checkCollisions();
        
        // Update camera to follow player
        this.updateCamera();
    }
    
    checkCollisions() {
        // Projectile vs Asteroid
        this.projectiles.forEach(projectile => {
            if (!projectile.alive) return;
            
            this.asteroids.forEach((asteroid, asteroidIndex) => {
                if (this.circleCollision(projectile, asteroid)) {
                    projectile.alive = false;
                    asteroid.health -= projectile.damage;
                    
                    // Create hit particles
                    this.createParticles(asteroid.x, asteroid.y, '#ffff00', 5);
                    
                    if (asteroid.health <= 0) {
                        this.asteroids.splice(asteroidIndex, 1);
                        this.score += Math.floor(asteroid.size);
                        this.createParticles(asteroid.x, asteroid.y, '#ff6600', 15);
                        
                        // Spawn new asteroid to maintain count
                        let x, y;
                        do {
                            x = Math.random() * CONFIG.MAP_WIDTH;
                            y = Math.random() * CONFIG.MAP_HEIGHT;
                        } while (this.distanceBetween(x, y, this.player.x, this.player.y) < 500);
                        
                        this.asteroids.push(new Asteroid(x, y));
                    }
                }
            });
        });
        
        // Player vs Asteroid
        this.asteroids.forEach(asteroid => {
            if (this.circleCollision(this.player, asteroid)) {
                this.player.health -= 1;
                this.createParticles(this.player.x, this.player.y, '#ff0000', 3);
                
                if (this.player.health <= 0) {
                    this.endGame();
                }
            }
        });
        
        this.updateUI();
    }
    
    circleCollision(obj1, obj2) {
        const dx = obj1.x - obj2.x;
        const dy = obj1.y - obj2.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        return distance < obj1.size + obj2.size;
    }
    
    distanceBetween(x1, y1, x2, y2) {
        return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
    }
    
    isInMapBounds(x, y) {
        return x >= 0 && x < CONFIG.MAP_WIDTH && y >= 0 && y < CONFIG.MAP_HEIGHT;
    }
    
    createParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, color));
        }
    }
    
    updateCamera() {
        // Center camera on player
        this.camera.x = this.player.x - this.canvas.width / 2;
        this.camera.y = this.player.y - this.canvas.height / 2;
        
        // Clamp camera to map bounds
        this.camera.x = Math.max(0, Math.min(this.camera.x, CONFIG.MAP_WIDTH - this.canvas.width));
        this.camera.y = Math.max(0, Math.min(this.camera.y, CONFIG.MAP_HEIGHT - this.canvas.height));
    }
    
    render() {
        // Clear canvas
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw star field background
        this.drawStarField();
        
        // Draw map bounds
        this.drawMapBounds();
        
        // Draw asteroids
        this.asteroids.forEach(asteroid => asteroid.render(this.ctx, this.camera));
        
        // Draw projectiles
        this.projectiles.forEach(p => p.render(this.ctx, this.camera));
        
        // Draw particles
        this.particles.forEach(p => p.render(this.ctx, this.camera));
        
        // Draw player
        this.player.render(this.ctx, this.camera, this.mouse);
    }
    
    drawStarField() {
        this.ctx.fillStyle = '#fff';
        const starDensity = 0.0005;
        const visibleStars = Math.floor(this.canvas.width * this.canvas.height * starDensity);
        
        // Prime numbers for pseudo-random star distribution
        const STAR_OFFSET_X = 137.5;
        const STAR_OFFSET_Y = 217.3;
        
        for (let i = 0; i < visibleStars; i++) {
            const x = (this.camera.x * 0.5 + i * STAR_OFFSET_X) % CONFIG.MAP_WIDTH;
            const y = (this.camera.y * 0.5 + i * STAR_OFFSET_Y) % CONFIG.MAP_HEIGHT;
            
            const screenX = x - this.camera.x;
            const screenY = y - this.camera.y;
            
            if (screenX >= 0 && screenX < this.canvas.width && 
                screenY >= 0 && screenY < this.canvas.height) {
                this.ctx.fillRect(screenX, screenY, 1, 1);
            }
        }
    }
    
    drawMapBounds() {
        this.ctx.strokeStyle = '#00ff00';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(-this.camera.x, -this.camera.y, CONFIG.MAP_WIDTH, CONFIG.MAP_HEIGHT);
        
        // Draw grid
        this.ctx.strokeStyle = 'rgba(0, 255, 0, 0.1)';
        this.ctx.lineWidth = 1;
        
        const gridSize = 200;
        const startX = Math.floor(this.camera.x / gridSize) * gridSize;
        const startY = Math.floor(this.camera.y / gridSize) * gridSize;
        
        for (let x = startX; x < this.camera.x + this.canvas.width; x += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(x - this.camera.x, 0);
            this.ctx.lineTo(x - this.camera.x, this.canvas.height);
            this.ctx.stroke();
        }
        
        for (let y = startY; y < this.camera.y + this.canvas.height; y += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y - this.camera.y);
            this.ctx.lineTo(this.canvas.width, y - this.camera.y);
            this.ctx.stroke();
        }
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('current-weapon').textContent = WEAPONS[this.currentWeapon].name;
        
        const healthPercent = (this.player.health / CONFIG.PLAYER_MAX_HEALTH) * 100;
        document.getElementById('health-fill').style.width = healthPercent + '%';
        
        // Change health bar color based on health
        const healthFill = document.getElementById('health-fill');
        if (healthPercent > 50) {
            healthFill.style.background = 'linear-gradient(90deg, #00ff00, #00cc00)';
        } else if (healthPercent > 25) {
            healthFill.style.background = 'linear-gradient(90deg, #ffff00, #ffaa00)';
        } else {
            healthFill.style.background = 'linear-gradient(90deg, #ff0000, #cc0000)';
        }
    }
    
    endGame() {
        this.gameOver = true;
        document.getElementById('final-score').textContent = this.score;
        document.getElementById('game-over').classList.remove('hidden');
    }
    
    restart() {
        document.getElementById('game-over').classList.add('hidden');
        this.gameOver = false;
        this.score = 0;
        this.currentWeapon = 0;
        this.projectiles = [];
        this.particles = [];
        this.init();
        this.switchWeapon(0);
    }
    
    gameLoop() {
        this.update();
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }
}

// Player Class
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = CONFIG.PLAYER_SIZE;
        this.health = CONFIG.PLAYER_MAX_HEALTH;
    }
    
    move(dx, dy) {
        this.x += dx;
        this.y += dy;
        
        // Clamp to map bounds
        this.x = Math.max(this.size, Math.min(this.x, CONFIG.MAP_WIDTH - this.size));
        this.y = Math.max(this.size, Math.min(this.y, CONFIG.MAP_HEIGHT - this.size));
    }
    
    render(ctx, camera, mouse) {
        const screenX = this.x - camera.x;
        const screenY = this.y - camera.y;
        
        // Calculate angle to mouse
        const angle = Math.atan2(mouse.y - screenY, mouse.x - screenX);
        
        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.rotate(angle);
        
        // Draw ship
        ctx.fillStyle = '#00ffff';
        ctx.strokeStyle = '#00aaaa';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.moveTo(this.size, 0);
        ctx.lineTo(-this.size, -this.size / 2);
        ctx.lineTo(-this.size / 2, 0);
        ctx.lineTo(-this.size, this.size / 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        
        // Draw thruster
        ctx.fillStyle = '#ff6600';
        ctx.beginPath();
        ctx.moveTo(-this.size / 2, -this.size / 4);
        ctx.lineTo(-this.size - 5, 0);
        ctx.lineTo(-this.size / 2, this.size / 4);
        ctx.closePath();
        ctx.fill();
        
        ctx.restore();
    }
}

// Asteroid Class
class Asteroid {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = CONFIG.ASTEROID_MIN_SIZE + Math.random() * (CONFIG.ASTEROID_MAX_SIZE - CONFIG.ASTEROID_MIN_SIZE);
        this.health = this.size * 2;
        this.maxHealth = this.health;
        this.speed = CONFIG.ASTEROID_SPEED_RANGE[0] + Math.random() * (CONFIG.ASTEROID_SPEED_RANGE[1] - CONFIG.ASTEROID_SPEED_RANGE[0]);
        this.angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(this.angle) * this.speed;
        this.vy = Math.sin(this.angle) * this.speed;
        this.rotation = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 0.05;
        
        // Generate random shape
        this.points = [];
        const numPoints = 8 + Math.floor(Math.random() * 4);
        for (let i = 0; i < numPoints; i++) {
            const angle = (i / numPoints) * Math.PI * 2;
            const radius = this.size * (0.8 + Math.random() * 0.4);
            this.points.push({
                x: Math.cos(angle) * radius,
                y: Math.sin(angle) * radius
            });
        }
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.rotation += this.rotationSpeed;
    }
    
    wrapAround() {
        if (this.x < 0) this.x = CONFIG.MAP_WIDTH;
        if (this.x > CONFIG.MAP_WIDTH) this.x = 0;
        if (this.y < 0) this.y = CONFIG.MAP_HEIGHT;
        if (this.y > CONFIG.MAP_HEIGHT) this.y = 0;
    }
    
    render(ctx, camera) {
        const screenX = this.x - camera.x;
        const screenY = this.y - camera.y;
        
        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.rotate(this.rotation);
        
        // Draw asteroid
        ctx.fillStyle = '#666';
        ctx.strokeStyle = '#999';
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        ctx.moveTo(this.points[0].x, this.points[0].y);
        for (let i = 1; i < this.points.length; i++) {
            ctx.lineTo(this.points[i].x, this.points[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        
        // Draw health bar
        const healthPercent = this.health / this.maxHealth;
        const barWidth = this.size * 2;
        const barHeight = 4;
        
        ctx.fillStyle = '#333';
        ctx.fillRect(-barWidth / 2, -this.size - 15, barWidth, barHeight);
        
        ctx.fillStyle = healthPercent > 0.5 ? '#00ff00' : (healthPercent > 0.25 ? '#ffff00' : '#ff0000');
        ctx.fillRect(-barWidth / 2, -this.size - 15, barWidth * healthPercent, barHeight);
        
        ctx.restore();
    }
}

// Projectile Class
class Projectile {
    constructor(x, y, angle, weapon, homing = false) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = weapon.projectileSpeed;
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;
        this.size = 3;
        this.color = weapon.color;
        this.damage = weapon.damage;
        this.alive = true;
        this.homing = homing;
        this.target = null;
    }
    
    update(asteroids) {
        // Homing missile logic
        if (this.homing) {
            if (!this.target || !asteroids.includes(this.target)) {
                // Find nearest asteroid
                let minDist = Infinity;
                asteroids.forEach(asteroid => {
                    const dist = Math.sqrt((asteroid.x - this.x) ** 2 + (asteroid.y - this.y) ** 2);
                    if (dist < minDist) {
                        minDist = dist;
                        this.target = asteroid;
                    }
                });
            }
            
            if (this.target) {
                const targetAngle = Math.atan2(this.target.y - this.y, this.target.x - this.x);
                let angleDiff = targetAngle - this.angle;
                
                // Normalize angle difference
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                
                // Turn towards target
                this.angle += Math.sign(angleDiff) * Math.min(Math.abs(angleDiff), CONFIG.MISSILE_TURN_SPEED);
                
                this.vx = Math.cos(this.angle) * this.speed;
                this.vy = Math.sin(this.angle) * this.speed;
            }
        }
        
        this.x += this.vx;
        this.y += this.vy;
    }
    
    render(ctx, camera) {
        const screenX = this.x - camera.x;
        const screenY = this.y - camera.y;
        
        ctx.save();
        
        if (this.homing) {
            // Draw missile
            ctx.translate(screenX, screenY);
            ctx.rotate(this.angle);
            
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.lineTo(-4, -3);
            ctx.lineTo(-4, 3);
            ctx.closePath();
            ctx.fill();
            
            // Exhaust trail
            ctx.fillStyle = '#ff6600';
            ctx.beginPath();
            ctx.arc(-6, 0, 2, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Draw regular projectile
            ctx.fillStyle = this.color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
            ctx.beginPath();
            ctx.arc(screenX, screenY, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
    }
}

// Particle Class
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4;
        this.life = 1;
        this.decay = 0.02;
        this.size = 2 + Math.random() * 3;
        this.color = color;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.vx *= 0.98;
        this.vy *= 0.98;
    }
    
    render(ctx, camera) {
        const screenX = this.x - camera.x;
        const screenY = this.y - camera.y;
        
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life;
        ctx.beginPath();
        ctx.arc(screenX, screenY, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

// Start the game when page loads
window.addEventListener('load', () => {
    new Game();
});
