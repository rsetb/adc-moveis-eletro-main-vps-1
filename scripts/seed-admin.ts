import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const db = new PrismaClient();

async function main() {
  // Só cria o admin padrão num banco sem nenhum usuário (primeira instalação).
  // Antes bastava não existir um usuário chamado "admin" (renomeado ou excluído)
  // para cada reinício recriar admin/admin123, uma porta de entrada conhecida.
  const users = await db.user.count();
  if (users > 0) {
    console.log(`Já existem ${users} usuário(s); admin padrão não criado.`);
    return;
  }

  const hash = await bcrypt.hash('admin123', 10);
  const user = await db.user.create({
    data: {
      username: 'admin',
      name: 'Administrador',
      password: hash,
      role: 'admin',
      active: true,
      canBeAssigned: true,
    },
  });

  console.log('Usuário admin criado com sucesso!');
  console.log('  Login:  admin');
  console.log('  Senha:  admin123');
  console.log('  Role:   admin');
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect());
