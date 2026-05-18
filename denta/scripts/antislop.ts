import { runAntislop } from "../tools/antislop";

runAntislop().catch((error) => {
  console.error(error);
  process.exit(1);
});
