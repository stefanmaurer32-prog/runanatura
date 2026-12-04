import type { DevelopmentGoal } from '../../../../lib/runa-development-plan';

export default function GoalFields({ goal }: { goal?: DevelopmentGoal }) {
  return <>
    <label>Mein Ziel
      <input name="title" required maxLength={160} defaultValue={goal?.title}/>
    </label>
    <label>Mein nächster Schritt
      <textarea name="nextStep" rows={3} maxLength={500} defaultValue={goal?.next_step}/>
    </label>
    <label>Zieldatum (freiwillig)
      <input name="target" type="date" min="1900-01-01" max="2199-12-31" defaultValue={goal?.target_on??''}/>
    </label>
  </>;
}
