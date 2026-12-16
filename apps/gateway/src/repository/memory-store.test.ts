import { createMemoryStore } from "@/repository/memory-store";
import { storeContract } from "@/repository/store.contract";

const store = createMemoryStore();

storeContract(() => store);
