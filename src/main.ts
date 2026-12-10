#!/usr/bin/env node
// The image's entry point: the almanac command (src/cli.ts).
import { main } from "./cli.ts";

process.exitCode = await main();
