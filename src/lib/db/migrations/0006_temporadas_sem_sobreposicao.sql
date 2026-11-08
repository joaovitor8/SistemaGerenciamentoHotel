-- Impede duas temporadas no mesmo dia, mesmo com gravações simultâneas.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "temporadas" ADD CONSTRAINT "temporadas_sem_sobreposicao" EXCLUDE USING gist (daterange("inicio", "fim", '[]') WITH &&);
