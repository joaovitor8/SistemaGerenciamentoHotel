-- Índices nas colunas usadas para buscar os dados de uma reserva, de um turno e de um período.
-- O PostgreSQL não cria índice sozinho em chave estrangeira; sem eles, cada conta e o dashboard varrem a tabela inteira.
CREATE INDEX IF NOT EXISTS "conta_lancamentos_reserva" ON "conta_lancamentos" ("reserva_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parcelas_pagamento" ON "parcelas" ("pagamento_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "parcelas_prevista" ON "parcelas" ("prevista");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comprovantes_reserva" ON "comprovantes" ("reserva_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hospedagem_acompanhantes_hospedagem" ON "hospedagem_acompanhantes" ("hospedagem_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "caixa_movimentos_turno" ON "caixa_movimentos" ("turno_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reservas_titular" ON "reservas" ("titular_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "reserva_noites_data" ON "reserva_noites" ("data");
