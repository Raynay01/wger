# This file is part of wger Workout Manager.
#
# wger Workout Manager is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# wger Workout Manager is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with Workout Manager.  If not, see <http://www.gnu.org/licenses/>.

# Django
from django.test import SimpleTestCase

# wger
from wger.intake import questionnaire as q


def section_ids(services) -> list[str]:
    return [s.id for s in q.sections_for(services)]


class FormTestCase(SimpleTestCase):
    """The form of the chosen services: shared questions once, each service its own part"""

    def test_combined_services_ask_shared_questions_once(self):
        ids = [question for section in q.form_json(q.SERVICES) for question in section['questions']]
        ids = [question['id'] for question in ids]
        self.assertEqual(len(ids), len(set(ids)))
        sections = section_ids(q.SERVICES)
        self.assertEqual(sections.count('saude'), 1)
        self.assertEqual(sections.count('musculoesqueletico'), 1)
        self.assertEqual(sections[0], 'sobre_voce')
        self.assertEqual(sections[-1], 'consentimento')

    def test_each_service_gets_its_own_part(self):
        nutrition = section_ids([q.NUTRITION])
        self.assertIn('rotina_alimentar', nutrition)
        self.assertNotIn('dor', nutrition)
        self.assertNotIn('seguranca', nutrition)

        physio = section_ids([q.PHYSIO])
        for section in ('motivo', 'historico_condicao', 'dor', 'funcionalidade', 'documentos'):
            self.assertIn(section, physio)
        self.assertNotIn('treino', physio)

    def test_training_screens_with_parq_physio_with_its_red_flags(self):
        training = q.questions_for([q.TRAINING])
        self.assertIn('parq_coracao', training)
        self.assertNotIn('sinais_alerta', training)
        physio = q.questions_for([q.PHYSIO])
        self.assertIn('sinais_alerta', physio)
        self.assertNotIn('parq_tontura', physio)
        # Chest pain is asked of both, once when both are chosen
        self.assertIn('parq_dor_peito', training)
        self.assertIn('parq_dor_peito', physio)

    def test_unknown_services_are_dropped(self):
        self.assertEqual(q.clean_services(['physio', 'x', 'nutrition']), ['nutrition', 'physio'])


class AnswerTestCase(SimpleTestCase):
    """Answers are kept in their stored form or refused"""

    def test_none_of_these_excludes_the_others(self):
        question = q.questions_for([q.PHYSIO])['historico_lesoes']
        self.assertEqual(q.clean_answer(question, ['fratura', 'nenhum']), ['fratura'])
        self.assertEqual(q.clean_answer(question, ['nenhum']), ['nenhum'])

    def test_scale_and_numbers_within_their_bounds(self):
        pain = q.questions_for([q.PHYSIO])['dor_agora']
        self.assertEqual(q.clean_answer(pain, 7), 7)
        with self.assertRaises(q.AnswerError):
            q.clean_answer(pain, 11)
        weight = q.questions_for([q.PHYSIO])['peso']
        self.assertEqual(q.clean_answer(weight, '72.5'), 72.5)
        with self.assertRaises(q.AnswerError):
            q.clean_answer(weight, 'muito')

    def test_whatsapp_needs_a_number_with_area_code(self):
        phone = q.questions_for([q.NUTRITION])['whatsapp']
        self.assertEqual(q.clean_answer(phone, '(14) 99999-0000'), '(14) 99999-0000')
        self.assertEqual(q.clean_answer(phone, '+55 14 99999-0000'), '+55 14 99999-0000')
        for bad in ('Teste', '99999-0000', '1234567890123456'):
            with self.assertRaises(q.AnswerError):
                q.clean_answer(phone, bad)

    def test_body_map_and_grid(self):
        questions = q.questions_for([q.PHYSIO])
        self.assertEqual(
            q.clean_answer(questions['regioes_dor'], ['lombar', 'joelho_d']),
            ['joelho_d', 'lombar'],
        )
        with self.assertRaises(q.AnswerError):
            q.clean_answer(questions['regioes_dor'], ['asa'])
        grid = questions['dificuldades']
        self.assertEqual(q.clean_answer(grid, {'escadas': 'muita'}), {'escadas': 'muita'})
        with self.assertRaises(q.AnswerError):
            q.clean_answer(grid, {'escadas': 'demais'})

    def test_unknown_keys_and_other_services_are_dropped(self):
        cleaned, errors = q.clean_answers(
            {'peso': 70, 'agua': '1_2l', 'inventada': 'x', 'dor_agora': 20},
            [q.PHYSIO],
        )
        self.assertEqual(cleaned, {'peso': 70})
        self.assertEqual(list(errors), ['dor_agora'])


class ConditionalTestCase(SimpleTestCase):
    """Follow-up questions appear with the answer that asks for them"""

    def test_hidden_required_questions_are_not_missing(self):
        without_pain = q.missing({'tem_dor': 'nao'}, [q.PHYSIO])
        self.assertNotIn('regioes_dor', without_pain)
        self.assertNotIn('dor_agora', without_pain)
        with_pain = q.missing({'tem_dor': 'sim'}, [q.PHYSIO])
        self.assertIn('regioes_dor', with_pain)
        self.assertIn('dor_agora', with_pain)

    def test_follow_up_shown_for_a_multiple_choice_answer(self):
        question = q.questions_for([q.NUTRITION])['alergias_outra']
        self.assertFalse(question.visible({'alergias': ['lactose']}))
        self.assertTrue(question.visible({'alergias': ['lactose', 'outra']}))


class WarningSignTestCase(SimpleTestCase):
    """Warning signs give guidance, the urgent ones first"""

    def test_urgent_first(self):
        signs = q.warning_signs(
            {'sinais_alerta': ['perda_peso', 'bexiga_intestino']},
            [q.PHYSIO],
        )
        self.assertEqual([s['option'] for s in signs], ['bexiga_intestino', 'perda_peso'])
        self.assertEqual(signs[0]['level'], q.URGENT)
        self.assertIn('urgência', signs[0]['text'])

    def test_the_list_keeps_the_urgent_signs_first(self):
        levels = [level for _question, _option, level, _text in q.WARNING_SIGNS]
        self.assertEqual(levels, sorted(levels, key=lambda level: level != q.URGENT))

    def test_only_questions_of_the_chosen_services(self):
        answers = {'parq_tontura': 'sim', 'sinais_alerta': ['nenhum']}
        self.assertEqual(q.warning_signs(answers, [q.PHYSIO]), [])
        self.assertEqual(len(q.warning_signs(answers, [q.TRAINING])), 1)

    def test_pregnancy_only_counts_when_asked(self):
        self.assertEqual(
            q.warning_signs({'gestante': 'sim', 'sexo': 'masculino'}, [q.NUTRITION]), []
        )
        self.assertEqual(
            len(q.warning_signs({'gestante': 'sim', 'sexo': 'feminino'}, [q.NUTRITION])), 1
        )


class ReportTestCase(SimpleTestCase):
    """The team reads the answers in words, not codes"""

    def test_report_and_summary_use_labels(self):
        answers = {
            'queixa_principal': 'Dor no joelho',
            'regioes_dor': ['joelho_d'],
            'dor_agora': 6,
            'tem_dor': 'sim',
            'dificuldades': {'escadas': 'muita'},
            'condicoes': ['hipertensao'],
        }
        report = q.report(answers, [q.PHYSIO])
        items = {i['id']: i['answer'] for s in report for i in s['items']}
        self.assertEqual(items['regioes_dor'], 'Joelho direito')
        self.assertEqual(items['dificuldades'], 'Subir escadas: Muita')
        self.assertEqual(items['dor_agora'], '6')
        summary = dict(q.summary(answers, [q.PHYSIO]))
        self.assertEqual(summary['Tem alguma destas condições?'], 'Pressão alta')
