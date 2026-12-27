#!/usr/bin/env python3
"""End-to-end Playwright + SwiftShader verification & screenshot suite."""
import asyncio
import base64
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:5173/"


async def shot(pg, name):
    data = await pg.evaluate("window.__FORTRESS__.capturePng()")
    out_path = OUT / name
    out_path.write_bytes(base64.b64decode(data.split(",", 1)[1]))
    print(f"  [SHOT] {name} ({out_path.stat().st_size // 1024} KB)", flush=True)


async def run():
    results = {}
    errors = []
    warnings = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
            ],
        )
        pg = await browser.new_page(viewport={"width": 1100, "height": 650})

        def on_console(m):
            if m.type == "error":
                msg = f"CONSOLE_ERR: {m.text}"
                errors.append(msg)
                print(msg, flush=True)
            elif m.type == "warning":
                warnings.append(f"WARN: {m.text}")
                print(f"CONSOLE_WARN: {m.text}", flush=True)

        pg.on("pageerror", lambda e: (errors.append(f"PAGEERROR: {e}"), print(f"PAGEERROR: {e}", flush=True)))
        pg.on("console", on_console)

        await pg.goto(URL, wait_until="domcontentloaded", timeout=60000)
        await pg.wait_for_function("window.__FORTRESS__ !== undefined", timeout=180000)
        await pg.evaluate("window.__FORTRESS__.setLoopPaused(true); window.__FORTRESS__.setHudVisible(false);")

        # 0. Render stats & map lint
        stats = await pg.evaluate("window.__FORTRESS__.getStats()")
        lint = await pg.evaluate("window.__FORTRESS__.debug.lintMap()")
        print("STATS:", json.dumps(stats), flush=True)
        print("LINT:", json.dumps(lint), flush=True)
        results["drawCalls_realistic"] = stats["drawCalls"] > 15
        results["lint_ok"] = lint["ok"]

        # 1. Walk & Sprint speed test on flat open path (Y=0.06 concrete surface)
        await pg.evaluate("window.__FORTRESS__.player.teleport(1.7, 0.06, 16.5, 0.0, 0.0, true);")
        s_walk = await pg.evaluate("window.__FORTRESS__.sim(['KeyW'], 1.0, { skipRender: true })")
        walk_dist = 16.5 - s_walk["pos"][2]
        await pg.evaluate("window.__FORTRESS__.player.teleport(1.7, 0.06, 16.5, 0.0, 0.0, true);")
        s_sprint = await pg.evaluate("window.__FORTRESS__.sim(['KeyW', 'ShiftLeft'], 1.0, { skipRender: true })")
        sprint_dist = 16.5 - s_sprint["pos"][2]
        print(f"SPEEDS: walk={walk_dist:.2f} m/s (endY={s_walk['pos'][1]}), sprint={sprint_dist:.2f} m/s (endY={s_sprint['pos'][1]})", flush=True)
        results["walk_speed_ok"] = 1.15 <= walk_dist <= 1.60
        results["sprint_speed_ok"] = 2.9 <= sprint_dist <= 3.85

        # 2. Wall collision test (solid concrete wall at X=-2.5, outer face Z=4.20)
        await pg.evaluate("window.__FORTRESS__.player.teleport(-2.5, 0.28, 5.2, 0.0, 0.0, true);")
        s_wall = await pg.evaluate("window.__FORTRESS__.sim(['KeyW', 'ShiftLeft'], 2.0, { skipRender: true })")
        print(f"WALL_TEST: final Z={s_wall['pos'][2]} (wall outer face ~4.20)", flush=True)
        results["wall_blocks"] = s_wall["pos"][2] > 4.30

        # 3. Closed front door blocks -> E opens -> walk through into cottage!
        await pg.evaluate("window.__FORTRESS__.setDoorInstant('frontDoor', false);")
        await pg.evaluate("window.__FORTRESS__.player.teleport(0.80, 0.28, 5.1, 0.0, -0.1, true);")
        s_closed = await pg.evaluate("window.__FORTRESS__.sim(['KeyW'], 1.4, { skipRender: true })")
        blocked_by_door = s_closed["pos"][2] > 4.05
        await pg.evaluate("window.__FORTRESS__.player.teleport(0.80, 0.28, 4.95, 0.0, -0.1, true);")
        s_hov = await pg.evaluate("window.__FORTRESS__.player.getState()")
        await pg.evaluate("window.__FORTRESS__.sim([], 1.2, { pressE: true, skipRender: true })")
        s_through = await pg.evaluate("window.__FORTRESS__.sim(['KeyW', 'ShiftLeft'], 1.3, { skipRender: true })")
        print(f"DOOR_TEST: closedZ={s_closed['pos'][2]} hovered={s_hov['hovered']} throughZ={s_through['pos'][2]} zone={s_through['zone']}", flush=True)
        results["door_blocks_and_opens"] = blocked_by_door and s_through["pos"][2] < 3.6 and s_through["zone"] in ("living", "library")

        # 4. Interaction occlusion test (outside aiming at hatch through wall -> no prompt!)
        await pg.evaluate("window.__FORTRESS__.player.teleport(-3.92, 0.28, 5.2, 0.0, -0.45, true);")
        s_occ = await pg.evaluate("window.__FORTRESS__.player.getState()")
        print(f"OCCLUSION_TEST: hovered={s_occ['hovered']}", flush=True)
        results["interaction_occluded"] = s_occ["hovered"] != "secretHatch"

        # 5. Fly controls test: double-Space -> Space up -> Shift+Space down -> double-Space land
        await pg.evaluate("window.__FORTRESS__.player.teleport(1.7, 0.06, 14.5, 0.0, 0.0, true);")
        s_fly = await pg.evaluate("window.__FORTRESS__.sim([], 0.1, { doubleSpace: true, skipRender: true })")
        s_up = await pg.evaluate("window.__FORTRESS__.sim(['Space'], 1.0, { skipRender: true })")
        s_down = await pg.evaluate("window.__FORTRESS__.sim(['ShiftLeft', 'Space'], 0.6, { skipRender: true })")
        s_land = await pg.evaluate("window.__FORTRESS__.sim([], 0.1, { doubleSpace: true, skipRender: true })")
        s_grav = await pg.evaluate("window.__FORTRESS__.sim([], 1.5, { skipRender: true })")
        print(f"FLY_TEST: mode={s_fly['mode']} upY={s_up['pos'][1]} downY={s_down['pos'][1]} landMode={s_land['mode']} gravY={s_grav['pos'][1]}", flush=True)
        results["fly_controls_ok"] = (
            s_fly["flying"]
            and s_up["pos"][1] > 2.5
            and s_down["pos"][1] < s_up["pos"][1] - 1.0
            and not s_land["flying"]
            and -0.05 <= s_grav["pos"][1] <= 0.15
        )

        # 6. Open Hatch & Spiral Stairs test (verifies ZERO yardSlab/terrain blockage + crisp floor contact at Y=-6.0!)
        await pg.evaluate("window.__FORTRESS__.setDoorInstant('secretHatch', true); window.__FORTRESS__.setDoorInstant('blastDoor', true);")
        await pg.evaluate("window.__FORTRESS__.player.teleport(-3.92, 0.15, 2.45, 0.0, 0.0, true);")
        s_drop = await pg.evaluate("window.__FORTRESS__.sim([], 0.6, { skipRender: true })")
        # Now drop onto East top tread (step 0) and confirm stair shaft is open downward
        await pg.evaluate("window.__FORTRESS__.player.teleport(-3.36, 0.12, 2.45, 0.0, 0.0, true);")
        s_stair0 = await pg.evaluate("window.__FORTRESS__.sim([], 0.3, { skipRender: true })")
        # Bottom exit through open sliding blast door -> basement floor Y=-6.00!
        await pg.evaluate("window.__FORTRESS__.player.teleport(-3.92, -5.92, 3.15, Math.PI, -0.1, true);")
        s_stair_bot = await pg.evaluate("window.__FORTRESS__.sim(['KeyW', 'ShiftLeft'], 1.0, { skipRender: true })")
        floor_ok = abs(s_stair_bot["pos"][1] - (-6.0)) < 0.08
        print(f"STAIR_TEST: dropY={s_drop['pos'][1]} step0Y={s_stair0['pos'][1]} botZ={s_stair_bot['pos'][2]} botY={s_stair_bot['pos'][1]} floorOk={floor_ok} zone={s_stair_bot['zone']}", flush=True)
        results["stairs_and_blastdoor_ok"] = s_stair0["pos"][1] < 0.25 and s_stair_bot["pos"][2] > 4.2 and floor_ok and s_stair_bot["zone"] == "basement"

        # 7. Sit & Stand test (Living Room sofa, aiming cleanly at cushion!)
        await pg.evaluate("window.__FORTRESS__.player.teleport(1.55, 0.28, -0.65, 0.0, -0.58, true);")
        s_sit_hov = await pg.evaluate("window.__FORTRESS__.player.getState()")
        await pg.evaluate("window.__FORTRESS__.sim([], 0.9, { pressE: true, skipRender: true })")
        s_seated = await pg.evaluate("window.__FORTRESS__.player.getState()")
        await shot(pg, "after_seated.png")
        await pg.evaluate("window.__FORTRESS__.sim([], 0.85, { pressE: true, skipRender: true })")
        s_stood = await pg.evaluate("window.__FORTRESS__.player.getState()")
        print(f"SIT_TEST: hov={s_sit_hov['hovered']} pose={s_seated['pose']} eyeY={s_seated['eyeY']} afterStand={s_stood['pose']}", flush=True)
        results["sit_ok"] = s_sit_hov["hovered"] == "sofa_living" and s_seated["pose"] == "seated" and s_stood["pose"] == "free"

        # 8. Minecraft-style Sleep test (Cottage Bed, aiming cleanly at mattress!)
        await pg.evaluate("window.__FORTRESS__.setWeather('night', true);")
        await pg.evaluate("window.__FORTRESS__.player.teleport(2.55, 0.28, -1.85, -Math.PI * 0.5, -0.58, true);")
        s_bed_hov = await pg.evaluate("window.__FORTRESS__.player.getState()")
        s_sleep_mid = await pg.evaluate("window.__FORTRESS__.sim([], 0.88, { pressE: true, skipRender: true })")
        await shot(pg, "after_sleeping.png")
        s_woke = await pg.evaluate("window.__FORTRESS__.sim([], 5.8, { skipRender: true })")
        # Try sleeping again at noon -> should refuse!
        await pg.evaluate("window.__FORTRESS__.player.teleport(2.55, 0.28, -1.85, -Math.PI * 0.5, -0.58, true);")
        s_noon_sleep = await pg.evaluate("window.__FORTRESS__.sim([], 0.3, { pressE: true, skipRender: true })")
        print(f"SLEEP_TEST: hov={s_bed_hov['hovered']} midPose={s_sleep_mid['pose']} wokePose={s_woke['pose']} wokeWeather={s_woke['weather']} noonRefused={s_noon_sleep['pose']}", flush=True)
        results["sleep_ok"] = (
            s_bed_hov["hovered"] == "bed_living"
            and s_woke["weather"] == "noon"
            and s_woke["pose"] == "free"
            and s_noon_sleep["pose"] == "free"
        )

        # 9. Visual screenshots across key zones & sky
        await pg.evaluate("window.__FORTRESS__.setWeather('night', true); window.__FORTRESS__.setMode('orbit', true); window.__FORTRESS__.goToPreset('exterior', true, true);")
        await shot(pg, "after_exterior_night.png")

        await pg.evaluate("window.__FORTRESS__.setWeather('noon', true); window.__FORTRESS__.player.teleport(1.7, 0.06, 14.5, 0.04, 0.42, true);")
        await shot(pg, "after_exterior_noon_sky.png")

        await pg.evaluate("window.__FORTRESS__.setWeather('rain', true); window.__FORTRESS__.setMode('orbit', true); window.__FORTRESS__.goToPreset('exterior', true, true);")
        await shot(pg, "after_exterior_rain.png")

        await pg.evaluate("window.__FORTRESS__.setWeather('night', true); window.__FORTRESS__.goToPreset('xray', true, true);")
        await shot(pg, "after_xray.png")
        await pg.evaluate("window.__FORTRESS__.setXRay(false, true);")

        await pg.evaluate("window.__FORTRESS__.setMode('orbit', true); window.__FORTRESS__.goToPreset('library', true, true);")
        await shot(pg, "after_library.png")
        await pg.evaluate("window.__FORTRESS__.goToPreset('living', true, true);")
        await shot(pg, "after_living.png")

        # Looking straight down into open spiral stair shaft from cottage interior!
        await pg.evaluate("window.__FORTRESS__.player.teleport(-2.35, 0.28, 2.45, Math.PI * 0.5, -0.78, true);")
        await shot(pg, "after_hatch_stairs.png")

        await pg.evaluate("window.__FORTRESS__.setMode('orbit', true);")
        for pid in ("basement", "bedrooms", "coldroom", "battery", "wifi", "energy_dam", "energy_solar"):
            if pid == "coldroom":
                await pg.evaluate("window.__FORTRESS__.setDoorInstant('coldDoor', true);")
            await pg.evaluate(f"window.__FORTRESS__.goToPreset('{pid}', true, true);")
            await shot(pg, f"after_{pid}.png")

        await browser.close()

    print("\n=== SUMMARY ===", flush=True)
    print("RESULTS:", json.dumps(results, indent=2), flush=True)
    print(f"ERRORS ({len(errors)}):", errors[:15], flush=True)
    print(f"WARNINGS ({len(warnings)}):", warnings[:15], flush=True)
    all_ok = all(results.values()) and len(errors) == 0 and len(warnings) == 0
    sys.exit(0 if all_ok else 1)


asyncio.run(run())
