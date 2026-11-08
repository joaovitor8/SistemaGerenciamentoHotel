-- Impede vender o mesmo quarto duas vezes, mesmo com gravações simultâneas.
-- A entrada conta e a saída não, então um hóspede pode sair e outro entrar no mesmo dia.
ALTER TABLE "alocacoes" ADD CONSTRAINT "alocacoes_sem_sobreposicao" EXCLUDE USING gist ("quarto_id" WITH =, daterange("entrada", "saida", '[)') WITH &&) WHERE ("ativa");
