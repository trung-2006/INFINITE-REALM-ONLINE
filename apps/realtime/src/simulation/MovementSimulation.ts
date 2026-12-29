import {
  MOVEMENT_PHYSICS_CONFIG,
  resolveZoneAt,
} from "../config/WorldSimulationConfig.js";
import type { ServerPhysicsWorld } from "./ServerPhysicsWorld.js";
import type { SimPlayer } from "./SimEntities.js";

/**
 * Authoritative server movement simulation:
 * Computes player position, velocity, jump, gravity, ground/platform height,
 * obstacle collisions, world boundary clamping, animation state, and zone ID.
 * Client NEVER supplies raw position!
 */
export class MovementSimulation {
  public stepPlayer(player: SimPlayer, physics: ServerPhysicsWorld, dt: number): void {
    if (player.isDead || player.disconnected) {
      player.vx = 0;
      player.vz = 0;
      player.animState = "IDLE";
      return;
    }

    const input = player.pendingInput;
    const moveX = input?.moveX ?? 0;
    const moveZ = input?.moveZ ?? 0;
    const isMoving = moveX * moveX + moveZ * moveZ > 1e-4;
    const isRunning = Boolean(input?.sprint && isMoving);
    const maxSpeed = isRunning
      ? MOVEMENT_PHYSICS_CONFIG.runSpeed
      : MOVEMENT_PHYSICS_CONFIG.walkSpeed;

    const targetVx = moveX * maxSpeed;
    const targetVz = moveZ * maxSpeed;

    const baseAccel = isMoving
      ? MOVEMENT_PHYSICS_CONFIG.acceleration
      : MOVEMENT_PHYSICS_CONFIG.deceleration;
    const accel = player.grounded
      ? baseAccel
      : baseAccel * MOVEMENT_PHYSICS_CONFIG.airControl;
    const blend = Math.min(1, accel * dt);

    player.vx += (targetVx - player.vx) * blend;
    player.vz += (targetVz - player.vz) * blend;
    if (!isMoving && Math.hypot(player.vx, player.vz) < 0.05) {
      player.vx = 0;
      player.vz = 0;
    }

    // Jump strictly requires grounded === true (no air-jump exploits!)
    if ((player.jumpQueued || input?.jump) && player.grounded) {
      player.vy = MOVEMENT_PHYSICS_CONFIG.jumpVelocity;
      player.grounded = false;
      player.jumpQueued = false;
    } else if (!player.grounded) {
      player.jumpQueued = false;
    }

    const pos = { x: player.x + player.vx * dt, y: player.y, z: player.z + player.vz * dt };
    physics.resolveHorizontalCollisions(pos, MOVEMENT_PHYSICS_CONFIG.colliderRadius);
    physics.clampToBounds(pos);

    const vert = physics.stepVertical(pos, player.vy, MOVEMENT_PHYSICS_CONFIG.colliderRadius, dt);
    player.x = pos.x;
    player.y = vert.y;
    player.z = pos.z;
    player.vy = vert.vy;
    player.grounded = vert.grounded;

    if (isMoving) {
      player.rotY = Math.atan2(moveX, moveZ);
    } else if (input?.facingYaw !== undefined) {
      player.rotY = input.facingYaw;
    }

    const horizSpeed = Math.hypot(player.vx, player.vz);
    if (!player.grounded) {
      player.animState = player.vy > 0.2 ? "JUMP" : "FALL";
    } else if (horizSpeed > 0.25) {
      player.animState = isRunning ? "RUN" : "WALK";
    } else {
      player.animState = "IDLE";
    }

    player.zoneId = resolveZoneAt(player.mapId, player.x, player.z);
  }
}
