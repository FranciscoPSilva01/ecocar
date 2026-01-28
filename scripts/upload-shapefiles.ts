import { Client } from "@replit/object-storage";
import { readFile } from "fs/promises";
import { join } from "path";

const bucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
if (!bucketId) {
  throw new Error("DEFAULT_OBJECT_STORAGE_BUCKET_ID is not set");
}

const client = new Client({ bucketId });

async function uploadShapefiles() {
  const files = [
    "PI_Municipios_20241_1763274432245.zip",
    "AREA_IMOVEL_1769539070084.zip",
    "RESERVA_LEGAL_1769539197240.zip",
    "ANM_PI.zip",
  ];

  console.log("Iniciando upload dos shapefiles para Object Storage...\n");

  for (const file of files) {
    const filePath = join(process.cwd(), "attached_assets", file);
    console.log(`Uploading ${file}...`);
    
    try {
      const buffer = await readFile(filePath);
      const objectPath = `.private/shapefiles/${file}`;
      
      await client.uploadFromBytes(objectPath, buffer);
      console.log(`✓ ${file} uploaded successfully to ${objectPath}`);
    } catch (error) {
      console.error(`✗ Failed to upload ${file}:`, error);
    }
  }

  console.log("\nUpload complete!");
}

uploadShapefiles();
