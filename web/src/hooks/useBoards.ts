import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { boardsApi } from '../api/boards';
import { queryKeys } from '../api/query-keys';

export function useBoards() {
  return useQuery({
    queryKey: queryKeys.boards.all,
    queryFn: ({ signal }) => boardsApi.list(signal),
  });
}

/** Opens the new board straight away: adding columns is the next thing anyone does. */
export function useCreateBoard() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: boardsApi.create,
    onSuccess: (board) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      void navigate(`/boards/${board.id}`);
    },
  });
}
